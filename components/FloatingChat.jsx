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
import {
  Sparkles,
  Send,
  X,
  Maximize2,
  Minimize2,
  Loader2,
  MessageCircle,
  Compass,
  BookOpen,
  Check,
  BarChart3,
  ListTree,
  PencilLine,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";
import { getChatContextForPath } from "@/lib/payollar-ai-guide";
import { usePayollarAi } from "@/lib/payollar-ai-context";
import { humanizeAiClientError } from "@/lib/openai-errors";
import { cn } from "@/lib/utils";

const FOLLOW_UPS_GUIDE = [
  "Rename Prime to Premium on the TVC table",
  "Set M1 Mon–Fri 30 secs to 1200 on TVC",
  "How do I edit time segments with the ⋯ menu?",
  "Check my card and suggest one fix",
];

const CHIP_ICONS = {
  compass: Compass,
  sparkles: Sparkles,
  chart: BarChart3,
  list: ListTree,
  book: BookOpen,
  edit: PencilLine,
};

function ChipIcon({ name, className }) {
  const Icon = CHIP_ICONS[name] || Sparkles;
  return <Icon className={className} strokeWidth={1.9} />;
}

function getBusyLabel(messages, isGuideMode) {
  const last = [...(messages || [])]
    .reverse()
    .find((m) => m.role === "assistant");
  for (const part of last?.parts || []) {
    if (!isToolOrDynamicToolUIPart(part)) continue;
    if (part.state === "output-available" || part.state === "output-error")
      continue;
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
  const [isEnlarged, setIsEnlarged] = useState(false);
  const [applyingProposalId, setApplyingProposalId] = useState(null);
  const [appliedProposalIds, setAppliedProposalIds] = useState(
    () => new Set()
  );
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
  }, [isOpen, isMinimized, isEnlarged]);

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
  const hasConversation = messages.length > 0;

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
      toast.error(
        humanizeAiClientError(
          error.message || "An error occurred. Please try again."
        )
      );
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

  const runChip = (chip) => {
    if (!chip) return;
    if (chip.needsRateCard && !rateCardId) {
      ask(chip.fallbackPrompt || chip.prompt);
      return;
    }
    ask(chip.prompt);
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
    setIsEnlarged(false);
    setIsOpen(false);
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-6 right-6 z-[60]" data-floating-chat>
        <button
          type="button"
          onClick={() => {
            setPosition(null);
            setIsOpen(true);
            setIsMinimized(false);
            setIsEnlarged(false);
          }}
          className={cn(
            "flex h-14 items-center justify-center rounded-full bg-[#0055ff] text-white shadow-lg shadow-[#0055ff]/30 transition hover:scale-105 hover:bg-[#0046d4]",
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

  const chips = Array.isArray(chatContext.suggestionChips)
    ? chatContext.suggestionChips.slice(0, 4)
    : [];

  return (
    <div
      ref={shellRef}
      className={cn(
        "fixed z-[60] w-[calc(100vw-2rem)] transition-[max-width] duration-200",
        isEnlarged
          ? "max-w-[560px] sm:w-[560px]"
          : "max-w-[420px] sm:w-[420px]",
        !position && "bottom-4 right-4 sm:bottom-6 sm:right-6"
      )}
      style={shellStyle}
      data-floating-chat
      onPointerMove={onDragMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        className={cn(
          "relative flex flex-col overflow-hidden rounded-[28px] border-[3px] border-white bg-white text-slate-900 shadow-[0_24px_64px_rgba(15,23,42,0.18)]",
          "animate-in fade-in zoom-in-95 duration-200",
          isEnlarged ? "h-[min(760px,90vh)]" : "h-[min(620px,88vh)]"
        )}
      >
        {/* Soft atmosphere */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_10%_0%,rgba(0,85,255,0.14),transparent_42%),radial-gradient(90%_70%_at_100%_20%,rgba(56,189,248,0.16),transparent_45%),radial-gradient(80%_60%_at_50%_100%,rgba(165,180,252,0.18),transparent_50%),linear-gradient(180deg,#f7f9ff_0%,#eef3ff_48%,#f8fafc_100%)]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -left-10 top-24 h-40 w-40 rounded-full bg-[#0055ff]/10 blur-3xl motion-safe:animate-pulse"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-8 bottom-28 h-36 w-36 rounded-full bg-sky-300/20 blur-3xl"
        />

        {/* Header */}
        <div
          className="relative z-10 flex cursor-grab items-center justify-between px-4 pb-2 pt-4 active:cursor-grabbing"
          onPointerDown={beginDrag}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-950 text-white shadow-sm">
              {isGuideMode ? (
                <Compass className="h-4.5 w-4.5" />
              ) : (
                <Sparkles className="h-4.5 w-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-[13px] font-bold tracking-[0.04em] text-slate-950">
                PAYOLLAR AI
              </h3>
              <p className="truncate text-[11px] text-slate-500">
                {isBusy ? "Typing…" : chatContext.headerSubtitle}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="hidden items-center gap-1 rounded-full border border-[#0055ff]/15 bg-white/70 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0055ff] backdrop-blur sm:inline-flex">
              <Sparkles className="h-3 w-3" />
              {chatContext.badge || (isGuideMode ? "Guide" : "AI")}
            </span>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-slate-400 backdrop-blur transition hover:bg-white hover:text-slate-700"
              onClick={() => {
                if (isMinimized) {
                  setIsMinimized(false);
                  return;
                }
                setIsEnlarged((prev) => !prev);
              }}
              aria-label={
                isMinimized
                  ? "Expand"
                  : isEnlarged
                    ? "Shrink panel"
                    : "Enlarge panel"
              }
            >
              {isMinimized || !isEnlarged ? (
                <Maximize2 className="h-3.5 w-3.5" />
              ) : (
                <Minimize2 className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-slate-400 backdrop-blur transition hover:bg-white hover:text-slate-700"
              onClick={closeChat}
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            <div className="relative z-10 flex-1 overflow-y-auto px-4 pb-2 pt-1 scrollbar-hide">
              {!hasConversation ? (
                <div className="flex min-h-full flex-col justify-center py-6">
                  <div className="mx-auto max-w-[320px] text-center">
                    {chatContext.eyebrow ? (
                      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                        {chatContext.eyebrow}
                      </p>
                    ) : null}
                    <h2 className="text-balance text-[1.65rem] font-semibold leading-[1.15] tracking-tight text-slate-950 [font-family:var(--font-heading)] sm:text-[1.85rem]">
                      {chatContext.greeting || "How can I help you"}{" "}
                      <span className="text-[#0055ff]">
                        {chatContext.greetingAccent || "today?"}
                      </span>
                    </h2>
                    {chatContext.welcome ? (
                      <p className="mx-auto mt-3 max-w-[280px] text-[13px] leading-relaxed text-slate-500">
                        {chatContext.welcome}
                      </p>
                    ) : null}
                  </div>

                  {chips.length ? (
                    <div className="mx-auto mt-7 grid w-full max-w-[340px] grid-cols-2 gap-2.5">
                      {chips.map((chip, index) => (
                          <button
                            key={chip.id}
                            type="button"
                            disabled={isBusy}
                            onClick={() => runChip(chip)}
                            style={{ animationDelay: `${80 + index * 60}ms` }}
                            className={cn(
                              "group flex items-center gap-2.5 rounded-2xl border border-white/80 bg-white/75 px-3 py-3 text-left shadow-[0_8px_24px_rgba(15,23,42,0.04)] backdrop-blur transition",
                              "hover:border-[#bfd4ff] hover:bg-white hover:shadow-[0_10px_28px_rgba(0,85,255,0.08)]",
                              "animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300",
                              "disabled:opacity-60"
                            )}
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#eef2ff] text-[#0055ff] transition group-hover:bg-[#0055ff] group-hover:text-white">
                              <ChipIcon name={chip.icon} className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-[12px] font-semibold leading-snug text-slate-800">
                              {chip.label}
                            </span>
                          </button>
                        ))}
                    </div>
                  ) : null}

                  {chatContext.guideHref ? (
                    <div className="mt-5 text-center">
                      <Link
                        href={chatContext.guideHref}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 transition hover:text-[#0055ff]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Written get-started guide
                      </Link>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-3 py-2">
                  {messages.map((message, index) => {
                    const messageText = message.parts
                      .filter((part) => part.type === "text")
                      .map((part) => part.text)
                      .join("");
                    const isUser = message.role === "user";
                    const isLastAssistant =
                      !isUser && index === messages.length - 1 && !isBusy;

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
                                ? "rounded-2xl rounded-br-md bg-[#0055ff] text-white shadow-sm shadow-[#0055ff]/20"
                                : "rounded-2xl rounded-bl-md border border-white/80 bg-white/85 text-slate-800 shadow-sm backdrop-blur"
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
                                className="rounded-full border border-white/80 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur transition hover:border-[#bfd4ff] hover:bg-white hover:text-[#0055ff] disabled:opacity-60"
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
                      className="rounded-2xl border border-[#bfd4ff] bg-white/90 p-3.5 shadow-sm backdrop-blur"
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
                          className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}

                  {isBusy ? (
                    <div className="flex justify-start">
                      <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-white/80 bg-white/85 px-3.5 py-2.5 shadow-sm backdrop-blur">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0055ff]" />
                        <span className="text-xs text-slate-500">
                          {busyLabel}
                        </span>
                      </div>
                    </div>
                  ) : null}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Composer */}
            <div className="relative z-10 px-3.5 pb-3.5 pt-1">
              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-1 rounded-full border border-white/90 bg-white/90 p-1.5 shadow-[0_10px_30px_rgba(15,23,42,0.08)] backdrop-blur"
              >
                <span className="ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-300">
                  {isGuideMode ? (
                    <Compass className="h-4 w-4" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </span>
                <div className="mx-0.5 h-5 w-px shrink-0 bg-slate-200" />
                <input
                  ref={inputRef}
                  name="message"
                  placeholder={chatContext.placeholder}
                  disabled={isBusy}
                  className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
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
                  className="h-10 w-10 shrink-0 rounded-full bg-[#0055ff] text-white shadow-md shadow-[#0055ff]/25 hover:bg-[#0046d4]"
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
