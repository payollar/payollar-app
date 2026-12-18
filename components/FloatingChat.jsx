"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  getToolOrDynamicToolName,
  isToolOrDynamicToolUIPart,
} from "ai";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sparkles,
  Send,
  X,
  Minimize2,
  Loader2,
  MessageCircle,
  Compass,
  BookOpen,
  ArrowRight,
  Check,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { getChatContextForPath } from "@/lib/payollar-ai-guide";
import { usePayollarAi } from "@/lib/payollar-ai-context";
import { cn } from "@/lib/utils";

const FOLLOW_UPS_GUIDE = [
  "Rename Prime to Premium on the TVC table",
  "Set M1 Mon–Fri 30 secs to 1200 on TVC",
  "How do I edit time segments with the ⋯ menu?",
  "Check my card and suggest one fix",
];

function getBusyLabel(messages, isGuideMode) {
  const last = [...(messages || [])].reverse().find((m) => m.role === "assistant");
  for (const part of last?.parts || []) {
    if (!isToolOrDynamicToolUIPart(part)) continue;
    if (part.state === "output-available" || part.state === "output-error") continue;
    const name = String(getToolOrDynamicToolName(part) || "");
    if (name === "get_rate_card_snapshot") return "Reading your rate card…";
    if (name === "propose_rate_card_edits") return "Preparing proposed edits…";
  }
  return isGuideMode ? "Guiding…" : "Thinking…";
}

const EDGE_PAD = 8;

function clampPosition(left, top, width, height) {
  if (typeof window === "undefined") return { left, top };
  const maxLeft = Math.max(EDGE_PAD, window.innerWidth - width - EDGE_PAD);
  const maxTop = Math.max(EDGE_PAD, window.innerHeight - height - EDGE_PAD);
  return {
    left: Math.min(Math.max(EDGE_PAD, left), maxLeft),
    top: Math.min(Math.max(EDGE_PAD, top), maxTop),
  };
}

function extractPendingProposals(messages) {
  const proposals = [];
  for (const message of messages || []) {
    if (message.role !== "assistant") continue;
    for (const part of message.parts || []) {
      if (!isToolOrDynamicToolUIPart(part)) continue;
      if (part.state !== "output-available") continue;
      const name = String(getToolOrDynamicToolName(part) || "");
      if (name !== "propose_rate_card_edits") continue;
      const output = part.output;
      if (
        output?.status === "pending_approval" &&
        Array.isArray(output.actions)
      ) {
        proposals.push({
          toolCallId: part.toolCallId,
          ...output,
        });
      }
    }
  }
  return proposals;
}

export function FloatingChat() {
  const pathname = usePathname();
  const { rateCardId, notifyRateCardEdited } = usePayollarAi();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [applyingProposalId, setApplyingProposalId] = useState(null);
  const [appliedProposalIds, setAppliedProposalIds] = useState(() => new Set());
  const [dismissedProposalIds, setDismissedProposalIds] = useState(
    () => new Set()
  );
  const [position, setPosition] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const shellRef = useRef(null);
  const dragRef = useRef(null);
  const didDragRef = useRef(false);
  const pagePathRef = useRef(pathname);
  const rateCardIdRef = useRef(rateCardId);

  pagePathRef.current = pathname;
  rateCardIdRef.current = rateCardId;

  const chatContext = useMemo(
    () => getChatContextForPath(pathname),
    [pathname]
  );

  const isAuthPage =
    pathname?.startsWith("/sign-in") ||
    pathname?.startsWith("/sign-up") ||
    pathname?.startsWith("/media-agency/sign") ||
    pathname === "/chat" ||
    pathname?.startsWith("/messages") ||
    pathname?.startsWith("/clip") ||
    pathname?.startsWith("/academy") ||
    pathname?.startsWith("/onboarding");

  const isGuideMode = chatContext.mode === "guide";

  useEffect(() => {
    const onResize = () => {
      setPosition((prev) => {
        if (!prev || !shellRef.current) return prev;
        const rect = shellRef.current.getBoundingClientRect();
        return clampPosition(prev.left, prev.top, rect.width, rect.height);
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (!shellRef.current) return;
      setPosition((prev) => {
        if (!prev) return prev;
        const rect = shellRef.current.getBoundingClientRect();
        return clampPosition(prev.left, prev.top, rect.width, rect.height);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [isOpen, isMinimized]);

  const beginDrag = (event) => {
    if (event.button !== 0) return;
    if (event.target?.closest?.("button, a, input, textarea")) return;
    const el = shellRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    didDragRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      width: rect.width,
      height: rect.height,
      capturing: false,
    };
  };

  const onDragMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!didDragRef.current && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      didDragRef.current = true;
      if (!drag.capturing) {
        drag.capturing = true;
        shellRef.current?.setPointerCapture?.(event.pointerId);
      }
    }
    if (!didDragRef.current) return;
    setPosition(
      clampPosition(
        drag.origLeft + dx,
        drag.origTop + dy,
        drag.width,
        drag.height
      )
    );
  };

  const endDrag = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.capturing) {
      shellRef.current?.releasePointerCapture?.(event.pointerId);
    }
    dragRef.current = null;
  };

  const shellStyle = position
    ? {
        left: position.left,
        top: position.top,
        right: "auto",
        bottom: "auto",
        colorScheme: "light",
      }
    : { colorScheme: "light" };

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest: ({
          id,
          messages,
          body,
          trigger,
          messageId,
        }) => {
          const ctx = getChatContextForPath(pagePathRef.current);
          return {
            body: {
              id,
              messages,
              trigger,
              messageId,
              ...(body || {}),
              pagePath: pagePathRef.current,
              pageId: ctx.pageId,
              rateCardId: rateCardIdRef.current || null,
            },
          };
        },
      }),
    []
  );

  const { messages, sendMessage, status, error } = useChat({
    transport,
  });

  const isBusy = status === "in_progress" || status === "submitted";
  const busyLabel = getBusyLabel(messages, isGuideMode);

  const pendingProposals = extractPendingProposals(messages).filter(
    (p) =>
      !appliedProposalIds.has(p.toolCallId) &&
      !dismissedProposalIds.has(p.toolCallId)
  );

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen, isMinimized, isBusy, pendingProposals.length]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, isMinimized]);

  useEffect(() => {
    if (error) {
      toast.error(error.message || "An error occurred. Please try again.");
    }
  }, [error]);

  if (isAuthPage) {
    return null;
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    const input = e.target.message.value.trim();
    if (!input || isBusy) return;
    sendMessage({ text: input });
    e.target.message.value = "";
    inputRef.current?.focus();
  };

  const ask = (text) => {
    if (!text?.trim() || isBusy) return;
    sendMessage({ text: text.trim() });
  };

  const applyProposal = async (proposal) => {
    if (!proposal?.rateCardId || !proposal.actions?.length) return;
    setApplyingProposalId(proposal.toolCallId);
    try {
      const response = await fetch(
        `/api/media-agency/rate-cards/${proposal.rateCardId}/ai-edit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ actions: proposal.actions }),
        }
      );
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not apply edits");
      }
      setAppliedProposalIds((prev) => new Set(prev).add(proposal.toolCallId));
      notifyRateCardEdited();
      toast.success(
        `Applied ${data.applied} change${data.applied === 1 ? "" : "s"}`
      );
      sendMessage({
        text: `Applied the approved edits (${data.applied} change${
          data.applied === 1 ? "" : "s"
        }). Confirm briefly what changed and what I should check next in the table.`,
      });
    } catch (err) {
      toast.error(err.message || "Failed to apply edits");
    } finally {
      setApplyingProposalId(null);
    }
  };

  const fabLabel = isGuideMode ? "Open rate card guide" : "Open chat";

  const closeChat = () => {
    dragRef.current = null;
    didDragRef.current = false;
    setPosition(null);
    setIsMinimized(false);
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <div
        className="fixed bottom-6 right-6 z-[60]"
        data-floating-chat
      >
        <button
          type="button"
          onClick={() => {
            setPosition(null);
            setIsOpen(true);
            setIsMinimized(false);
          }}
          className={cn(
            "flex h-14 items-center justify-center rounded-full bg-[#0055ff] text-white shadow-lg shadow-[#0055ff]/25 transition hover:scale-105 hover:bg-[#0046d4]",
            isGuideMode ? "w-auto gap-2 px-4" : "w-14"
          )}
          aria-label={fabLabel}
        >
          {isGuideMode ? (
            <>
              <Compass className="h-5 w-5" />
              <span className="text-sm font-semibold">Guide</span>
            </>
          ) : (
            <MessageCircle className="h-6 w-6" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      ref={shellRef}
      className={cn(
        "fixed z-[60] w-[calc(100vw-2rem)] max-w-[460px] sm:w-[460px]",
        !position && "bottom-4 right-4 sm:bottom-6 sm:right-6"
      )}
      style={shellStyle}
      data-floating-chat
      onPointerMove={onDragMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="flex h-[min(560px,85vh)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl shadow-slate-900/15">
        {/* Header — forced light; drag from here */}
        <div
          className="flex cursor-grab items-center justify-between border-b border-slate-100 bg-white px-4 py-3 active:cursor-grabbing"
          onPointerDown={beginDrag}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef2ff]">
              {isGuideMode ? (
                <Compass className="h-4 w-4 text-[#0055ff]" />
              ) : (
                <Sparkles className="h-4 w-4 text-[#0055ff]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-950">
                Payollar AI
              </h3>
              <p className="truncate text-[11px] text-slate-500">
                {isBusy ? "Typing…" : chatContext.headerSubtitle}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              onClick={() => setIsMinimized(!isMinimized)}
              aria-label={isMinimized ? "Expand" : "Minimize"}
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              onClick={closeChat}
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            <div className="scrollbar-hide flex-1 space-y-3 overflow-y-auto bg-[#fafbfd] px-3.5 py-4">
              {messages.length === 0 && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-100 bg-white px-4 py-4 text-center shadow-sm">
                    <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#eef2ff]">
                      {isGuideMode ? (
                        <Compass className="h-5 w-5 text-[#0055ff]" />
                      ) : (
                        <Sparkles className="h-5 w-5 text-[#0055ff]" />
                      )}
                    </div>
                    {chatContext.welcomeTitle ? (
                      <p className="text-sm font-semibold text-slate-950">
                        {chatContext.welcomeTitle}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      {chatContext.welcome}
                    </p>
                    {isGuideMode ? (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            ask(
                              "Show me exactly how to edit time segments (⋯ on Time Class / Segment → Edit segments…) and how to change a price cell."
                            )
                          }
                          className="rounded-xl border border-slate-200 bg-[#fafbfd] px-2.5 py-2 text-[11px] font-semibold text-slate-700 transition hover:border-[#bfd4ff] hover:bg-[#f5f8ff] disabled:opacity-60"
                        >
                          Show me how
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || !rateCardId}
                          onClick={() =>
                            ask(
                              rateCardId
                                ? "Look at my rate card snapshot and propose one useful edit I can approve (rename a bad segment or fill an empty price if obvious from context)."
                                : "I want you to edit for me — remind me to select a station first."
                            )
                          }
                          className="rounded-xl border border-[#bfd4ff] bg-[#eef2ff] px-2.5 py-2 text-[11px] font-semibold text-[#0055ff] transition hover:bg-[#e0e9ff] disabled:opacity-60"
                        >
                          Edit for me
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {Array.isArray(chatContext.guideSteps) &&
                  chatContext.guideSteps.length ? (
                    <div className="rounded-2xl border border-[#bfd4ff] bg-white p-3.5 shadow-sm">
                      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#0055ff]">
                        Editing checklist
                      </p>
                      <ol className="space-y-1">
                        {chatContext.guideSteps.slice(0, 5).map((step, i) => (
                          <li key={step}>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                ask(
                                  `Help me with step ${i + 1}: ${step}. Explain where to click and what to fill in.`
                                )
                              }
                              className="flex w-full items-start gap-2.5 rounded-xl px-2 py-1.5 text-left text-xs text-slate-700 transition hover:bg-[#f5f8ff] disabled:opacity-60"
                            >
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-[10px] font-bold text-[#0055ff]">
                                {i + 1}
                              </span>
                              <span className="leading-snug">{step}</span>
                            </button>
                          </li>
                        ))}
                      </ol>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          ask(
                            rateCardId
                              ? "Look at my rate card snapshot and tell me the quickest useful edits to make next, then offer to apply one concrete change if I want."
                              : "Walk me through editing this rate card with exact clicks: segments via ⋯ on Time Class / Segment, Days, prices, Add rate row, Publish."
                          )
                        }
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0055ff] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#0046d4] disabled:opacity-60"
                      >
                        {rateCardId ? "Suggest edits for this card" : "Guide me through editing"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {isGuideMode ? "Ask about" : "Quick questions"}
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {chatContext.quickQuestions.slice(0, 5).map((question) => (
                        <button
                          key={question}
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (
                              /open the full agency get-started guide|full get-started guide/i.test(
                                question
                              ) &&
                              chatContext.guideHref
                            ) {
                              ask(
                                `Where is the full agency get-started guide? Please point me to ${chatContext.guideHref} and summarize the Smart rate card section.`
                              );
                              return;
                            }
                            ask(question);
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-medium text-slate-700 shadow-sm transition hover:border-[#bfd4ff] hover:bg-[#f5f8ff] hover:text-slate-950 disabled:opacity-60"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  </div>

                  {chatContext.guideHref ? (
                    <Link
                      href={chatContext.guideHref}
                      className="inline-flex items-center gap-1.5 px-0.5 text-xs font-medium text-[#0055ff] hover:underline"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Written get-started guide
                    </Link>
                  ) : null}
                </div>
              )}

              {messages.map((message, index) => {
                const messageText = message.parts
                  .filter((part) => part.type === "text")
                  .map((part) => part.text)
                  .join("");
                const isUser = message.role === "user";
                const isLastAssistant =
                  !isUser &&
                  index === messages.length - 1 &&
                  !isBusy;

                return (
                  <div key={message.id} className="space-y-2">
                    <div
                      className={cn(
                        "flex",
                        isUser ? "justify-end" : "justify-start"
                      )}
                    >
                      <div
                        className={cn(
                          "max-w-[88%] px-3.5 py-2.5 text-sm leading-relaxed",
                          isUser
                            ? "rounded-2xl rounded-br-md bg-[#0055ff] text-white"
                            : "rounded-2xl rounded-bl-md border border-slate-100 bg-white text-slate-800 shadow-sm"
                        )}
                      >
                        {!isUser ? (
                          <div className="mb-1.5 flex items-center gap-1.5">
                            {isGuideMode ? (
                              <Compass className="h-3 w-3 text-[#0055ff]" />
                            ) : (
                              <Sparkles className="h-3 w-3 text-[#0055ff]" />
                            )}
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              {isGuideMode ? "Guide" : "AI"}
                            </span>
                          </div>
                        ) : null}
                        {isUser ? (
                          <div className="whitespace-pre-wrap text-[13px]">
                            {messageText}
                          </div>
                        ) : (
                          <ReactMarkdown
                            components={{
                              p: ({ children }) => (
                                <p className="mb-2 text-[13px] text-slate-700 last:mb-0">
                                  {children}
                                </p>
                              ),
                              h1: ({ children }) => (
                                <p className="mb-2 text-sm font-semibold text-slate-950">
                                  {children}
                                </p>
                              ),
                              h2: ({ children }) => (
                                <p className="mb-2 text-sm font-semibold text-slate-950">
                                  {children}
                                </p>
                              ),
                              h3: ({ children }) => (
                                <p className="mb-1.5 text-[13px] font-semibold text-slate-950">
                                  {children}
                                </p>
                              ),
                              ul: ({ children }) => (
                                <ul className="mb-2 list-disc space-y-1 pl-4 text-[13px] text-slate-700 last:mb-0">
                                  {children}
                                </ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="mb-2 list-decimal space-y-1 pl-4 text-[13px] text-slate-700 last:mb-0">
                                  {children}
                                </ol>
                              ),
                              li: ({ children }) => (
                                <li className="leading-snug">{children}</li>
                              ),
                              code: ({ children }) => (
                                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px] text-slate-800">
                                  {children}
                                </code>
                              ),
                              strong: ({ children }) => (
                                <strong className="font-semibold text-slate-950">
                                  {children}
                                </strong>
                              ),
                              a: ({ href, children }) => (
                                <a
                                  href={href}
                                  className="font-medium text-[#0055ff] underline underline-offset-2"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {children}
                                </a>
                              ),
                            }}
                          >
                            {messageText}
                          </ReactMarkdown>
                        )}
                      </div>
                    </div>

                    {isLastAssistant && isGuideMode ? (
                      <div className="flex flex-wrap gap-1.5 pl-0.5">
                        {FOLLOW_UPS_GUIDE.map((q) => (
                          <button
                            key={q}
                            type="button"
                            disabled={isBusy}
                            onClick={() => ask(q)}
                            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm transition hover:border-[#bfd4ff] hover:bg-[#f5f8ff] hover:text-[#0055ff] disabled:opacity-60"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {pendingProposals.map((proposal) => (
                <div
                  key={proposal.toolCallId}
                  className="rounded-2xl border border-[#bfd4ff] bg-white p-3.5 shadow-sm"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0055ff]">
                    Proposed edits — approve to apply
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {proposal.summary}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {(proposal.lines || []).map((line) => (
                      <li
                        key={line}
                        className="flex items-start gap-2 text-xs text-slate-600"
                      >
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#0055ff]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  {proposal.warnings?.length ? (
                    <p className="mt-2 text-[11px] text-amber-700">
                      {proposal.warnings.join(" · ")}
                    </p>
                  ) : null}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={applyingProposalId === proposal.toolCallId}
                      onClick={() => applyProposal(proposal)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0055ff] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0046d4] disabled:opacity-60"
                    >
                      {applyingProposalId === proposal.toolCallId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Apply to rate card
                    </button>
                    <button
                      type="button"
                      disabled={applyingProposalId === proposal.toolCallId}
                      onClick={() =>
                        setDismissedProposalIds((prev) =>
                          new Set(prev).add(proposal.toolCallId)
                        )
                      }
                      className="rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}

              {isBusy ? (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-slate-100 bg-white px-3.5 py-2.5 shadow-sm">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0055ff]" />
                    <span className="text-xs text-slate-500">{busyLabel}</span>
                  </div>
                </div>
              ) : null}
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-slate-100 bg-white px-3 py-3">
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <Input
                  ref={inputRef}
                  name="message"
                  placeholder={chatContext.placeholder}
                  disabled={isBusy}
                  className="h-10 min-h-[40px] flex-1 rounded-full border-slate-200 bg-[#fafbfd] text-sm text-slate-900 shadow-none placeholder:text-slate-400 focus-visible:border-[#0055ff] focus-visible:ring-[#0055ff]/20"
                  autoComplete="off"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      const form = e.currentTarget.form;
                      if (form) {
                        handleSubmit({
                          preventDefault: () => {},
                          target: form,
                        });
                      }
                    }
                  }}
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={isBusy}
                  className="h-10 w-10 shrink-0 rounded-full bg-[#0055ff] text-white hover:bg-[#0046d4]"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </form>
              <p className="mt-2 text-center text-[10px] text-slate-400">
                AI can make mistakes. Verify rates before publishing.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
