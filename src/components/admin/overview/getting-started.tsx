"use client";

import { CheckCircle2Icon, CircleIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { hideChecklist } from "@/app/setup/actions";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

export type ChecklistItem = { id: string; title: string; hint: string; href: string; done: boolean; external?: boolean };

/** The new host's to-do list on the overview, until everything is done or they hide it. */
export function GettingStarted({ items }: { items: ChecklistItem[] }) {
  const [pending, start] = useTransition();
  const done = items.filter((i) => i.done).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Getting started</CardTitle>
        <CardDescription>
          {done} of {items.length} done. Work through these before the party.
        </CardDescription>
        <CardAction>
          <Button size="icon-sm" variant="ghost" aria-label="Hide getting started" disabled={pending} onClick={() => start(async () => void (await hideChecklist()))}>
            <XIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Progress value={(done / items.length) * 100} aria-label="Setup progress" />
        <ul className="grid gap-1 sm:grid-cols-2">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={i.href} target={i.external ? "_blank" : undefined} className="flex gap-3 rounded-md p-2 hover:bg-accent">
                {i.done ? <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <CircleIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
                <span className="flex flex-col">
                  <span className={i.done ? "text-sm text-muted-foreground line-through" : "text-sm font-medium"}>{i.title}</span>
                  {!i.done && <span className="text-xs text-muted-foreground">{i.hint}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
