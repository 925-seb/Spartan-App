# Scope change: opt-in direct messaging (F-9, US-10)

Deliverable 1 listed messaging as out of scope for the first release. The team has now asked for it so that matched peers can actually connect. This note records the change and the rules that keep it inside the privacy constraints (C-1).

## Requirement

**F-9.** A verified student may send text messages to a peer from their Discover Peers matches, if both students have turned on "Accept messages from my matches".

## User story US-10

As a student, I want to message a classmate I matched with, so we can meet up without sharing personal contact details.

| AC | Rule | Test (`tests/messaging.test.ts`) |
|---|---|---|
| AC1 | Messaging is **off by default**. A student turns it on or off in Profile. | TC-30 |
| AC2 | Two matched students who both opted in can message; the recipient sees an unread count. | TC-31 |
| AC3 | If I have not opted in, I cannot send and am told how to turn messages on. | TC-32 |
| AC4 | If the peer has not opted in, no one can message them and no Message button appears. | TC-33 |
| AC5 | Students who are not matched cannot message each other, even by direct URL. | TC-34 |
| AC6 | Turning messaging off stops new messages; old threads stay readable. | TC-35 |
| AC7 | Block: the thread is hidden and each student disappears from the other's matches. | TC-36 |
| AC8 | Report: the reported message goes to the Directory Administrator at `/admin/reports`, who can suspend the sender's messaging. | TC-37 |

Also tested: only received messages can be reported; empty, too long and rate-limited messages are refused; text is HTML-escaped; deleting a profile deletes its messages (F-6); the unread count in the nav.

Limits: 1 to 1,000 characters per message, 30 messages per hour per sender. Messages are escaped plain text with no links rendered and no attachments.

## Privacy (C-1)

- Messages show only the first name the peer chose to share. Email is never shown.
- No one outside the two students can read a thread. The only exception is a copy of a single reported message.
- The KR1 metrics record that a message was sent, with no user id and no text.

## Risks

Harassment and spam are the main new risks. They are mitigated by opt-in on both sides, match-only messaging, block, report, admin suspension and the rate limit. The team should review the reports queue weekly during the pilot.
