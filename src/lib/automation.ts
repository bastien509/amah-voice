import { z } from "zod";

// Triggers are evaluated by the widget in the visitor's browser; the server
// validates and posts the message when one fires.
export const TriggerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("time_on_page"), seconds: z.number().int().min(1).max(3600) }),
  z.object({ type: z.literal("page_url"), contains: z.string().trim().min(1).max(300), seconds: z.number().int().min(0).max(3600) }),
  z.object({ type: z.literal("first_visit"), seconds: z.number().int().min(0).max(3600) }),
  z.object({ type: z.literal("returning_visitor"), seconds: z.number().int().min(0).max(3600) }),
  z.object({ type: z.literal("exit_intent") }),
  z.object({ type: z.literal("scroll_depth"), percent: z.number().int().min(10).max(100) }),
]);

export type Trigger = z.infer<typeof TriggerSchema>;

export const AutomationSchema = z.object({
  name: z.string().trim().min(2, "Give the automation a name").max(80),
  enabled: z.boolean().default(true),
  trigger: TriggerSchema,
  message: z.string().trim().min(1, "Write the message to send").max(1000),
});

export function describeTrigger(t: Trigger): string {
  switch (t.type) {
    case "time_on_page":
      return `After ${t.seconds}s on any page`;
    case "page_url":
      return `On pages containing “${t.contains}”${t.seconds ? ` after ${t.seconds}s` : ""}`;
    case "first_visit":
      return `First-time visitors${t.seconds ? ` after ${t.seconds}s` : ""}`;
    case "returning_visitor":
      return `Returning visitors${t.seconds ? ` after ${t.seconds}s` : ""}`;
    case "exit_intent":
      return "When the visitor is about to leave";
    case "scroll_depth":
      return `After scrolling ${t.percent}% of a page`;
  }
}
