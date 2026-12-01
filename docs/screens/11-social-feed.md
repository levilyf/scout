# 11 — Social Feed

**Reference position:** Row 3, column 1.  
**Route contract:** `/social`.  
**Tab:** Social (selected).  
**Purpose:** A purchase-first feed of detected purchases the author approved and allowed Scout to share automatically. This is not a general transaction feed.

## Visual composition

- Black canvas with the compact lowercase `scout.` wordmark.
- No primary create-post button. The feed is populated through the purchase review flow.
- Each post shows avatar, display name, username, relative timestamp, optional product image, merchant/category, and only the purchase fields allowed by the author's sharing preferences.
- Bottom action row may contain reactions and comments after moderation and authorization are implemented.
- Five-tab navigation with Social active.
- The reference post is a visual fixture only. Never ship fabricated real-user content in production.

## Purchase-to-post lifecycle

1. A supported source creates a local pending purchase candidate.
2. Scout shows the candidate for review with merchant, amount, currency, date, and source label where available.
3. Ignore keeps it out of finance totals and social.
4. Approve confirms the expense in the private finance ledger.
5. If the owner has separately enabled automatic purchase sharing, the confirmed expense is placed in the local share outbox.
6. A backend publisher validates ownership, current preference, category/item exclusions, audience, mutual friendship and block state before creating a social projection.
7. The feed reads only that authorized social projection, never a friend's private transaction record.

## Controls and behavior

| Element | Interaction | Required result |
|---|---|---|
| Avatar/name/username | Tap | Open author's profile, subject to profile visibility and block rules. |
| Overflow menu | Tap | Show hide, report and block actions allowed for the viewer. |
| Post media | Tap | Open media viewer/post detail if media is supported. |
| Reaction | Tap | Like/unlike once; server-authorized with rollback on failure. |
| Comment count | Tap | Open post detail/comments only after moderation controls exist. |
| Shared metadata/amount | Tap | Open the shared post detail, never a private transaction record. |
| Bottom tabs | Tap | Navigate root tabs. |

## Privacy contract

- Pending and ignored candidates never enter Social.
- Manual expenses, income, transfers, account balances, account identifiers, and raw source messages are never automatically shared.
- Auto-sharing is a separate opt-in preference, off by default.
- Only confirmed detected expenses are eligible.
- Users can disable auto-sharing and exclude categories or individual purchases.
- Only the owner's permitted mutual-friend audience can receive a post. Friendship alone does not grant visibility.
- Shared payloads are minimal: merchant, amount/currency, category, purchase date, and approved media if supported.
- No raw SMS/notification text, balance, income, account identifier, or unrelated transaction history.
- Turning automation off prevents future publication. Removal/revocation must be supported by backend policy; explain that already-seen/copied content cannot necessarily be recalled.

## States

- Loading feed.
- Populated feed with server-authorized purchase projections.
- Empty feed with friend-discovery action.
- Media loading/failure.
- Like/comment mutation pending only when those features are enabled.
- Offline cached feed with stale indicator where meaningful.
- Report/hide/block confirmation and result.
- Error with retry.
- Signed-out/session-expired: immediately clear feed.

## Navigation and scroll

- Feed scrolls vertically; tab bar remains fixed.
- Returning from post detail/profile restores feed scroll offset.
- No mandatory manual composer in the initial product flow.

## Accessibility

- Avatar, author and timestamp have semantic grouping.
- Image alt text describes content supplied by author or safe fallback.
- Reaction controls announce liked state and count.
- Financial metadata is spoken with explicit shared context, not just amount.

## Acceptance checklist

- [ ] No create-post button in the primary feed.
- [ ] Only confirmed detected expenses can enter the share outbox.
- [ ] Auto-sharing requires explicit opt-in.
- [ ] Category/item exclusions and audience controls are enforced server-side.
- [ ] No private transaction query is used to render another user's feed.
- [ ] Block, removal, report and revocation rules are enforced.
- [ ] Empty/error/offline/media states verified.
