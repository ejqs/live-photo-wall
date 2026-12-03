"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { acceptInviteAction } from "./actions";
import { track } from "@/lib/analytics";

export function InviteForm(props: { token: string; name: string; email: string; eventName: string | null; role: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const first = props.name.split(" ")[0];

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-xl">Welcome, {first}</CardTitle>
        <CardDescription>
          {props.eventName ? (
            <>
              You&apos;re {props.role === "owner" ? "hosting" : "helping with"} the photo wall for <strong className="text-foreground">{props.eventName}</strong>. Choose a password to get
              started.
            </>
          ) : (
            "Choose a password to get started."
          )}
        </CardDescription>
      </CardHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const password = String(f.get("password") ?? "");
          if (password !== String(f.get("confirm") ?? "")) return setError("The two passwords don't match.");
          setError(null);
          start(async () => {
            const r = await acceptInviteAction(props.token, password);
            if (r.error) return setError(r.error);
            track("invite_accepted");
            router.replace("/account");
            router.refresh();
          });
        }}
      >
        <CardContent>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <Input id="email" name="email" type="email" autoComplete="username" value={props.email} readOnly />
              <FieldDescription>You sign in with this.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
              <FieldDescription>At least 10 characters.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm">Password again</FieldLabel>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending && <Spinner data-icon="inline-start" />}
            Continue
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
