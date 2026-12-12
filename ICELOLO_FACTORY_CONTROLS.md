# Icelolo Factory Controls for Ivan and Tendai

Recorded on 11 December 2026 from the factory visit findings supplied by Tendai. Ivan is the factory point of contact and main system user, he handles packing machine records and cash, and he is the person who keeps the factory records current. Tendai is the CEO and owner who oversees the business from his phone. The factory team has 10 workers. The physical flow observed was bags of raw baobab in storage, then mixers, then packaging machines, then finished storage. Push notifications and offline capability are the most important aspect of the system for both users, because the factory connection is unreliable and Tendai needs to act on events without opening the app to check.

## Role assignment

| Person | Akudha role | What they do in the system | What they cannot do |
|---|---|---|---|
| Ivan | Processing administrator with his own staff ID and PIN | Records mixer and packing counts reported by the floor teams on the factory device, checks inventory and labels, reviews sourcing weights for reconciliation, handles cash sales and records them | Cannot create sourcing records, cannot see harvester payouts, cannot create vendor consignments or see vendor money fields |
| Tendai | Super administrator with a separate staff ID and PIN | Receives push notifications on his phone for anomalies, negative balances, low stock, failed sync and finished stock check ins, reviews the owner daily update, the ops queue, print history and reconciliation, manages staff accounts | Nothing is blocked by role, so discipline matters and Tendai should review rather than record daily entries |
| Denzil, Watmore, Tatenda and Kuda | No system login, mixers under Ivan | Their physical mixer work is recorded by Ivan as completed batch counts | Cannot use the system directly |
| Joe | No system login, runs packing machines | Operates packing machines and reports counts to Ivan | Cannot use the system directly |
| Ladies packing team | No system login | Hand pack finished sachets and report counts to Ivan | Cannot use the system directly |
| Supply buyers | No system login | Purchase raw baobab from suppliers spread across Zimbabwe | Their weights become sourcing records captured by the assigned weigher |

The segregation above already existed in the permission model and is enforced again on the server sync route, where a processing admin token can only synchronise processing records, a field coordinator token can only synchronise harvest records in the assigned region, and a distribution manager token can only synchronise consignments for the assigned hub. Staff accounts for Ivan and Tendai should be created by an administrator through the staff access panel, with individual PINs that are never shared in chat or written on the factory wall.

## Operating reality confirmed by Tendai

| Area | Confirmed reality | Control implication |
|---|---|---|
| Supply | Suppliers are spread across Zimbabwe and deliveries fluctuate. Replenishment is triggered by gaps appearing in the storage area rather than by a fixed schedule | Bag stock level in the system becomes the reorder signal, so the storage gap should appear as a low bag balance before it appears as an empty floor space |
| Intake weighing | Anyone assigned on the day weighs and records arrivals | The recorder changes by day, so the signed in device user remains the accountable record holder and the daily update shows whose totals moved |
| Mixers | Denzil, Watmore, Tatenda and Kuda run the mixers | Yield variance reasons should be attributable to a mixer shift pattern Tendai can review over time |
| Packing machines | Joe runs the packing machines and Ivan handles packing records | Recording and production stay as separate hands because Ivan records counts reported by Joe rather than operating the machines himself |
| Hand packing | The ladies do the packing work after the machines | Finished unit counts originate from the packing team and enter the system through Ivan at the factory device |
| Finished storage check in | There is no definite system for checking finished product into storage and anyone can order the finished product | This is the largest open control gap. A check in record with a named checker and counter is needed before dispatch balances can be trusted |
| Sales money | Sales are paid to Ivan and Tendai. Cash can be handled by either, Tendai is paid when he delivers, and transfers go to Tendai | Transfer sales already land with the owner. Cash held by Ivan needs same day recording and handover discipline because cash leaves no system trail by itself |
| Delivery and checking | Tendai delivers stock and does the checking himself | Delivery confirmation by the owner is a strong control, provided dispatched units in the system match what Tendai loaded |
| Existing records | Inventory records stock received and a sales record kept on a phone | Opening balances for the system should come from that phone sales record totals at cutover, captured as counted opening stock rather than edited history |
| Acceptable loss | A 3 percent loss is acceptable | Weekly physical count variance beyond 3 percent should flag for owner review. Whether the same 3 percent should tighten the per batch yield band is a decision for Tendai, because normal batch variation may exceed it |
| Physical counts | No one currently counts physical stock on a routine | A weekly count pair needs to be assigned, ideally Ivan with a second person, comparing against the owner update balances |
| Daily update timing | The update follows the sales record rather than a fixed clock time | Ivan sends the copied owner update after the day sales record is complete |

## Physical flow mapped to system records

| Stage | System record | Main fraud point | Control now in place |
|---|---|---|---|
| Raw baobab bags in storage | Harvest record with kilograms, bag count, grade and payout | Inflated intake weight collecting excess payout, or bags removed before weighing | Bags arrive in standard 50 kg bags, so the form shows expected kilograms from the bag count beside the weighed kilograms, the owner update flags any record differing by more than 5 percent, a field coordinator captures weight and cannot see payout amounts, and processing admin cannot create sourcing records |
| Mixers | Processing batch with raw kilograms in and sachets out | Output undercounted so packaged stock can be skimmed, or raw usage overstated to hide missing bags | Vault limit rejects processing above available raw stock, yield outside 8.5 to 11.5 sachets per kilogram is flagged anomalous, and an anomalous batch now cannot save without a written variance reason that is stored with the batch |
| Packaging machines and labels | Sachets produced plus audited label print jobs | Unrecorded packaged units or repeated label prints | Production printing requires an approved template, a scanned sample before multi copy runs and a reason for reprints, with operator, product, barcode, size and copies recorded |
| Finished storage and dispatch | Consignment with dispatched, sold and returned spoiled units | Vendor sales underreported while stock leaves the factory | Only the distribution role creates consignments, the server rejects any consignment where sold plus returned exceeds dispatched, and the daily update shows vendor stock held as dispatched minus sold minus returned |
| Write offs and adjustments | Immutable inventory movements with reasons | Stock written off on paper while units remain sellable | Write offs require a reason, movements are append only in the server inventory, and balances are reconciled against movement totals |
| Offline capture on the factory device | Queued sync payloads with idempotency identifiers | The same batch posted twice after reconnecting | Showing offline work is safe on the device, idempotency keys make resubmission return duplicate instead of creating a second record, and the server stamps the acting user from the session rather than trusting the device |

## Push notifications and offline capability

Push notifications and offline capability are the most important aspect of the system. The factory connection is unreliable, and Tendai needs to act on events without opening the app to check.

Offline capability is already in place. The app stores inventory in IndexedDB, queues mutations with idempotency keys and exponential retry, pulls a full snapshot on reconnect, and shows plain states such as Saved, Waiting to sync and Needs attention. The service worker caches the app shell and label assets. The UI remains usable during a connection loss, and the session check no longer blocks the landing page, so a slow connection does not freeze the screen.

Push notifications need a small amount of new work. The service worker in public/sw.js handles cache and offline only, and there is no push listener, no subscription endpoint and no server side event trigger yet. The notification list below is the priority order Tendai needs on his phone, and each one should carry a deep link into the relevant workspace.

1. Anomalous batch recorded, because an unexplained yield variance is the earliest signal of skimming or a counting error.
2. Negative raw pulp or finished sachet balance, because a clamped dashboard hides the exact deficit.
3. Failed sync for more than five minutes, because offline work that never reaches the server is invisible to the owner.
4. Low stock or expiring lot, because stock gaps are the reorder signal Tendai already uses.
5. Finished stock checked into storage, because this closes the largest control gap once the check in record exists.
6. Print job recorded for more than a threshold number of copies, because repeated labels are the packaging fraud vector.
7. Weekly physical count variance beyond 3 percent, because that is the agreed acceptable loss boundary.
8. Every website cart order, because the customer order is saved in Akudha Operations with items, quantities and total, and Ivan or Tendai marks it fulfilled after packing and dispatch.

## Controls added on 11 December 2026

Anomalous processing batches now require a variance reason of at least 8 characters in the interface and the server schema recomputes the yield band from recorded weights, so removing the warning in the browser cannot bypass the rule. The reason is stored on the server batch record through both the direct batch route and the offline sync route. The owner daily digest and its integrity flags are covered by unit tests, the server rule is covered by integration tests, and both behaviours are covered by browser tests on phone and desktop projects.

## Residual risks and decisions still needed

The system records counts that people enter, so it cannot prove a physical count by itself. The finished stock check in is still missing and is the top control gap. Ivan records counts reported by Joe on the packing machines and by the ladies hand packing, which keeps recording and production as separate hands, but a finished stock check in with a named checker and counter is still needed before dispatch balances can be trusted. Adding a check in record with a checker field and a counter field is the recommended next schema slice, because it is the difference between knowing what was packed and knowing what was stored.

Weekly physical stock counts still need a named owner pair, ideally Ivan counting with a second person present and Tendai comparing the count against the system balance in the daily update. Cash handling at vendor level is outside the current records and should be minimised or receipted separately, because the system tracks units sold rather than cash received at the vendor. Label stock that is preprinted outside the system should be counted like finished stock until it is used under an audited print job.

The honest claim for this system is deterrence through attributable records, separated duties and fast variance visibility. A worker or manager who knows that every anomalous batch needs a written reason, that the owner receives a push notification the same day, that negative balances cannot hide behind a clamped dashboard figure, and that a weekly physical count compares against the system balance has far less room to steal quietly. Physical counts and owner review remain the human controls that close the remaining gap.
