# NestGym: WhatsApp templates you need on Meta

NestGym sends every message below through an approved WhatsApp template. Create them once in **Meta Business Suite → WhatsApp Manager → Message templates**, or let the app do it for you:

```
cd backend
node scripts/wa-templates.js          # shows APPROVED / PENDING / REJECTED / MISSING
node scripts/wa-templates.js create   # submits every missing template
```

Run it on the server that has the WhatsApp token (VM .204). Source of truth: `backend/utils/waTemplates.js`. If you change a template there, update this file too.

**Rules for each template**

- Language: English (`en`). Name must match exactly.
- Variables `{{1}}`, `{{2}}`... must stay in the order shown. You may reword the text, not the variables.
- Do not start or end the body with a variable, and no two variables side by side.
- Header = DOCUMENT means: pick *Media → Document* as header; the app attaches the PDF.
- Until a template is APPROVED, that message fails (see Settings → WhatsApp → Recent reminders). Nothing else breaks.
- Each message uses the gym's WhatsApp credits. Turn events on or off in Settings → WhatsApp.

Also needed (shared with other Pixelate apps, not in this file): `user_otp` for login / vault codes.

## Summary

| # | Template name | Category | Header | Sent when |
|---|---|---|---|---|
| 1 | `nestgym_payment_receipt` | UTILITY | DOCUMENT | Payment recorded / receipt button |
| 2 | `nestgym_fee_payment_link` | UTILITY | - | Monthly due payment link |
| 3 | `nestgym_membership_activated` | UTILITY | - | First plan sold |
| 4 | `nestgym_membership_renewed` | UTILITY | - | Plan renewed / sold again |
| 5 | `nestgym_plan_expiring` | UTILITY | - | 3 days before plan ends |
| 6 | `nestgym_plan_expired` | UTILITY | - | Plan ended, not renewed |
| 7 | `nestgym_membership_frozen` | UTILITY | - | Plan frozen |
| 8 | `nestgym_membership_resumed` | UTILITY | - | Freeze ended |
| 9 | `nestgym_announcement` | UTILITY | - | Announcement sent on WhatsApp |
| 10 | `nestgym_birthday_wish` | MARKETING | - | Member birthday |
| 11 | `nestgym_anniversary_wish` | MARKETING | - | Marriage anniversary |
| 12 | `nestgym_member_checkin` | UTILITY | - | Member check-in / out |
| 13 | `nestgym_staff_checkin` | UTILITY | - | Trainer / staff check-in |
| 14 | `nestgym_staff_leave_request` | UTILITY | - | Leave requested |
| 15 | `nestgym_staff_leave_decision` | UTILITY | - | Leave approved / rejected |
| 16 | `nestgym_staff_absent` | UTILITY | - | Staff not checked in |

## Template details

### 1. `nestgym_payment_receipt`

- Category: UTILITY, Header: DOCUMENT
- Sent when: Payment recorded / receipt button

**Body**

```
Hi {{1}},

Thank you for your payment at *{{2}}*. Your receipt is attached.

🧾 Receipt no: *{{4}}*
✅ Amount paid: *{{3}}*
💳 Balance due: *{{5}}*

Please keep this receipt for your records. For any question about your membership or payment, reply to this message or speak to the front desk.

Train hard, stay consistent! 💪
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | amount | Rs. 4,130 |
| `{{4}}` | receiptNo | INV-00025 |
| `{{5}}` | balance | Rs. 4,130 |

### 2. `nestgym_fee_payment_link`

- Category: UTILITY
- Sent when: Monthly due payment link

**Body**

```
Hi {{1}},

A fee of *{{3}}* is due at *{{2}}* (invoice {{4}}).

💳 Pay securely online: {{5}}

If you have already paid, please ignore this message. Thank you!
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | amount | Rs. 2,000 |
| `{{4}}` | invoiceNo | INV-00025 |
| `{{5}}` | link | https://nestgym.in/pay/abc123 |

### 3. `nestgym_membership_activated`

- Category: UTILITY
- Sent when: First plan sold

**Body**

```
Hi {{1}}, welcome to *{{2}}*! 🎉

Your membership is confirmed.

🏋️ Plan: *{{3}}*
📅 Valid from *{{4}}* to *{{5}}*

Carry your member ID or the NestGym app when you visit. Let's crush those goals together! 💪
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | plan | Gold - 3 Months |
| `{{4}}` | start | 01 Dec 2026 |
| `{{5}}` | end | 01 Mar 2027 |

### 4. `nestgym_membership_renewed`

- Category: UTILITY
- Sent when: Plan renewed / sold again

**Body**

```
Hi {{1}}, your membership at *{{2}}* has been renewed ✅

🏋️ Plan: *{{3}}*
📅 Valid from *{{4}}* to *{{5}}*

Thank you for staying with us. Keep the streak going! 🔥
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | plan | Gold - 3 Months |
| `{{4}}` | start | 01 Mar 2027 |
| `{{5}}` | end | 30 May 2027 |

### 5. `nestgym_plan_expiring`

- Category: UTILITY
- Sent when: 3 days before plan ends

**Body**

```
Hi {{1}}, your membership at *{{2}}* ends on *{{3}}* ⏳

Renew before it ends so your training doesn't stop. Visit the front desk or reply to this message and we'll help you renew.

Thank you!
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | date | 04 Dec 2026 |

### 6. `nestgym_plan_expired`

- Category: UTILITY
- Sent when: Plan ended, not renewed

**Body**

```
Hi {{1}}, your membership at *{{2}}* ended on *{{3}}*.

We'd love to see you back! Renew at the front desk or reply to this message and we'll set it up for you. 💪
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | date | 28 Nov 2026 |

### 7. `nestgym_membership_frozen`

- Category: UTILITY
- Sent when: Plan frozen

**Body**

```
Hi {{1}}, your membership at *{{2}}* is paused for *{{3}} days* ❄️

It resumes on *{{4}}*, and your end date has moved ahead by the same days, so you don't lose any of your plan.

Take care!
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | days | 10 |
| `{{4}}` | resume | 11 Dec 2026 |

### 8. `nestgym_membership_resumed`

- Category: UTILITY
- Sent when: Freeze ended

**Body**

```
Hi {{1}}, welcome back! Your membership at *{{2}}* is active again ✅

📅 Your plan now ends on *{{3}}*.

See you at the gym! 💪
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | end | 11 Mar 2027 |

### 9. `nestgym_announcement`

- Category: UTILITY
- Sent when: Announcement sent on WhatsApp

**Body**

```
Hi {{1}}, an update from *{{2}}* 📢

*{{3}}*
{{4}}

For any question, reply to this message or speak to the front desk.
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | title | Gym closed on Sunday |
| `{{4}}` | message | The gym stays closed on 7 Dec for maintenance. Regular timings resume on Monday. |

### 10. `nestgym_birthday_wish`

- Category: MARKETING
- Sent when: Member birthday

**Body**

```
Happy Birthday, {{1}}! 🎂🎉

Everyone at *{{2}}* wishes you a healthy, strong and happy year ahead.

Enjoy your day! 💪
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |

### 11. `nestgym_anniversary_wish`

- Category: MARKETING
- Sent when: Marriage anniversary

**Body**

```
Happy Anniversary, {{1}}! 💐

Warm wishes to you and your family from everyone at *{{2}}*.

Have a wonderful day!
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |

### 12. `nestgym_member_checkin`

- Category: UTILITY
- Sent when: Member check-in / out

**Body**

```
Hi {{1}}, you checked {{3}} at *{{2}}* ✅

Have a great workout!
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Rahul Sharma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | detail | in at 07:15 AM |

### 13. `nestgym_staff_checkin`

- Category: UTILITY
- Sent when: Trainer / staff check-in

**Body**

```
Hi {{1}}, your attendance at *{{2}}* is marked: checked {{3}} ✅
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Priya Verma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | detail | in at 06:02 AM |

### 14. `nestgym_staff_leave_request`

- Category: UTILITY
- Sent when: Leave requested

**Body**

```
New leave request at *{{2}}* 📝

{{1}} has asked for leave: {{3}}.

Open NestGym to approve or reject it.
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Priya Verma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | detail | Casual leave, 12 Dec to 13 Dec |

### 15. `nestgym_staff_leave_decision`

- Category: UTILITY
- Sent when: Leave approved / rejected

**Body**

```
Hi {{1}}, your leave request at *{{2}}* has been {{3}}.

Open NestGym for details.
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Priya Verma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | detail | approved (12 Dec to 13 Dec) |

### 16. `nestgym_staff_absent`

- Category: UTILITY
- Sent when: Staff not checked in

**Body**

```
Hi {{1}}, there is no check-in from you at *{{2}}* today ({{3}}).

If you are working, please check in on NestGym. If you are on leave, please apply for it.
```

| Variable | Meaning | Sample value |
|---|---|---|
| `{{1}}` | name | Priya Verma |
| `{{2}}` | gym | Iron Fitness Patna |
| `{{3}}` | detail | 04 Dec 2026 |
