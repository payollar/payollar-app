"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acceptTeamInvite } from "@/actions/team";
import {
  clearTeamInviteToken,
  storeTeamInviteToken,
} from "@/lib/team-invite-cookie";

export function AcceptInviteClient({
  token,
  inviteEmail,
  userEmail,
  signedIn,
  signInHref,
  signUpHref,
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const autoAcceptStarted = useRef(false);

  const emailMatches =
    signedIn &&
    String(userEmail || "").trim().toLowerCase() ===
      String(inviteEmail || "").trim().toLowerCase();

  useEffect(() => {
    storeTeamInviteToken(token);
  }, [token]);

  const onAccept = () => {
    setError("");
    startTransition(async () => {
      const result = await acceptTeamInvite(token);
      if (!result?.success) {
        setError(result?.error || "Could not accept invite");
        toast.error(result?.error || "Could not accept invite");
        return;
      }
      clearTeamInviteToken();
      toast.success("Welcome to the team");
      router.push(result.redirectTo || "/");
      router.refresh();
    });
  };

  useEffect(() => {
    if (!emailMatches || autoAcceptStarted.current || pending) return;
    autoAcceptStarted.current = true;
    onAccept();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailMatches]);

  if (!signedIn) {
    return (
      <div className="mt-6 space-y-3">
        <p className="text-sm text-slate-600">
          Create an account or sign in with <strong>{inviteEmail}</strong> to
          join. We’ll bring you straight back here.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild className="h-11 flex-1 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8]">
            <Link href={signUpHref}>Create account</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 flex-1 rounded-full">
            <Link href={signInHref}>Sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!emailMatches) {
    return (
      <div className="mt-6 space-y-3">
        <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          You’re signed in as <strong>{userEmail}</strong>, but this invite is
          for <strong>{inviteEmail}</strong>. Sign in with the invited email to
          continue.
        </p>
        <Button asChild variant="outline" className="h-11 w-full rounded-full">
          <Link href={signInHref}>Switch account</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-3">
      {error ? (
        <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      ) : (
        <p className="rounded-2xl bg-[#e8f1ff] px-4 py-3 text-sm text-[#1d4ed8]">
          Signed in as <strong>{userEmail}</strong> — joining the team…
        </p>
      )}
      <Button
        type="button"
        className="h-11 w-full rounded-full bg-[#2563eb] hover:bg-[#1d4ed8]"
        disabled={pending}
        onClick={onAccept}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {pending ? "Accepting…" : "Accept invite"}
      </Button>
    </div>
  );
}
