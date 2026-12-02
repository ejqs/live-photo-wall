"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type ShownInvite = { url: string; expiresAt: number; who: string; event: string };

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        })
      }
    >
      {done ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
      {done ? "Copied" : label}
    </Button>
  );
}

/** Shows a freshly made invite link once (only its hash is stored, so it can't be shown again). */
export function InviteDialog({ invite, onClose }: { invite: ShownInvite | null; onClose: () => void }) {
  const expires = invite ? new Date(invite.expiresAt).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : "";
  const message = invite
    ? `Hi ${invite.who.split(" ")[0]}! Here's your link to set up the photo wall for ${invite.event}. Open it to choose a password, then a short setup walks you through the rest:\n\n${invite.url}\n\nThe link works once and expires ${expires}.`
    : "";
  return (
    <Dialog open={!!invite} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send this invite to {invite?.who}</DialogTitle>
          <DialogDescription>
            Copy it now: for safety it isn&apos;t shown again. You can always make a new one, which cancels this one.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="invite-url">Invite link</FieldLabel>
          <div className="flex gap-2">
            <Input id="invite-url" readOnly value={invite?.url ?? ""} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <CopyButton text={invite?.url ?? ""} label="Copy" />
          </div>
          <FieldDescription>Works once. Expires {expires}.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="invite-msg">Message to send</FieldLabel>
          <Textarea id="invite-msg" readOnly rows={6} value={message} className="text-sm" />
        </Field>
        <DialogFooter>
          <CopyButton text={message} label="Copy message" />
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
