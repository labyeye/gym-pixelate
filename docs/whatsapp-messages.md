# NestGym WhatsApp messages

All templates (name, category, text, order of values) live in code: `backend/utils/waTemplates.js`.
Nothing about templates goes in `.env`; only the platform token + phone number id do.

## Events

| When                                       | Template                                                         | Goes to                                        | Switch (Settings → WhatsApp)        |
| ------------------------------------------ | ---------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------- |
| Payment recorded                           | `nestgym_payment_receipt` (PDF attached)                         | member                                         | Payment receipt (on)                |
| "Send receipt on WhatsApp" button          | same                                                             | member                                         | always (manual)                     |
| Plan sold, first ever                      | `nestgym_membership_activated`                                   | member                                         | Membership confirmed / renewed (on) |
| Plan sold / renewed, later                 | `nestgym_membership_renewed`                                     | member                                         | same                                |
| Plan frozen                                | `nestgym_membership_frozen`                                      | member                                         | Membership paused / resumed (on)    |
| Freeze ends (manual or automatic)          | `nestgym_membership_resumed`                                     | member                                         | same                                |
| Announcement saved with "Send on WhatsApp" | `nestgym_announcement`                                           | its audience (all / active / expiring / staff) | per announcement                    |
| Monthly due link                           | `nestgym_fee_payment_link`                                       | member                                         | Fee payment links (on)              |
| 3 days before plan ends                    | `nestgym_plan_expiring`                                          | member                                         | off by default                      |
| Plan ended, not renewed                    | `nestgym_plan_expired`                                           | member                                         | off by default                      |
| Birthday / anniversary                     | `nestgym_birthday_wish` / `nestgym_anniversary_wish` (Marketing) | member                                         | off by default                      |
| Member check-in/out                        | `nestgym_member_checkin`                                         | member                                         | off by default                      |
| Staff check-in, leave, absent              | `nestgym_staff_*`                                                | staff / owner                                  | off by default                      |

The master switch and member WhatsApp opt-out always win. Each message uses the gym's WhatsApp credits.
Login OTP still uses the existing `user_otp` template (shared with the other Pixelate apps, not changed).

## Put them on Meta (once)

On the server (VM .204):

```
node scripts/wa-templates.js create   # submits every missing template for approval
node scripts/wa-templates.js          # shows APPROVED / PENDING / REJECTED / MISSING for each
```

Until a template is APPROVED, that event's message fails (logged in Settings → WhatsApp → Recent reminders);
nothing else breaks.
