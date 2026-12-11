# Icelolo Factory Controls for Elvis and Tendai

Recorded on 11 December 2026 from the factory visit findings supplied by the owner. Elvis is the point of contact and manager at the Icelolo factory and will be the primary daily user of Akudha. The factory team has 10 workers. The physical flow observed was bags of raw baobab in storage, then mixers, then packaging machines, then finished storage. Tendai owns the business and needs to stay current with operations without being present for every transaction. Fraud prevention is a design requirement, not an accusation against any person, and no fraud was observed during the visit.

## Role assignment

| Person | Akudha role | What they do in the system | What they cannot do |
|---|---|---|---|
| Elvis | Processing administrator with his own staff ID and PIN | Records the mixer and packing counts reported by the floor teams on the factory device, checks inventory and labels, reviews sourcing weights for reconciliation | Cannot create sourcing records, cannot see harvester payouts, cannot create vendor consignments or see vendor money fields |
| Tendai | Super administrator with a separate staff ID and PIN | Reviews the Today owner daily update, the ops queue, print history and reconciliation, and manages staff accounts | Nothing is blocked by role, so discipline matters and Tendai should review rather than record daily entries |
| Factory workers | No shared login | Their physical work is recorded by Elvis as completed counts | Cannot use Elvis PIN, because a shared PIN destroys accountability for every record entered under it |

The segregation above already existed in the permission model and is enforced again on the server sync route, where a processing admin token can only synchronise processing records, a field coordinator token can only synchronise harvest records in the assigned region, and a distribution manager token can only synchronise consignments for the assigned hub. Staff accounts for Elvis and Tendai should be created by an administrator through the staff access panel, with individual PINs that are never shared in chat or written on the factory wall.

## Operating reality confirmed by Tendai on 11 December 2026

| Area | Confirmed reality | Control implication |
|---|---|---|
| Supply | Suppliers are spread across Zimbabwe and deliveries fluctuate. Replenishment is triggered by gaps appearing in the storage area rather than by a fixed schedule | Bag stock level in the system becomes the reorder signal, so the storage gap should appear as a low bag balance before it appears as an empty floor space |
| Intake weighing | Anyone assigned on the day weighs and records arrivals | The recorder changes by day, so the signed in device user remains the accountable record holder and the daily update shows whose totals moved |
| Mixers | Denzil, Watmore, Tatenda and Kuda run the mixers | Yield variance reasons should be attributable to a mixer shift pattern Tendai can review over time |
| Packing machines | Joe and Ivan run the packing machines and Elvis does not | Elvis records counts reported by the packing team rather than operating the machines himself, which keeps recording and production as separate hands |
| Hand packing | The ladies do the packing work after the machines | Finished unit counts originate from the packing team and enter the system through Elvis at the factory device |
| Finished storage check in | There is no definite system for checking finished product into storage and anyone can order finished product after packing | This is the largest open control gap. A check in record with a named checker and counter is needed before dispatch balances can be trusted |
| Sales money | Sales are paid to Ivan and Tendai. Cash can be handled by either, Tendai is paid when he delivers stock himself, and transfers go to Tendai | Transfer sales already land with the owner. Cash held by Ivan needs same day recording and handover discipline because cash leaves no system trail by itself |
| Delivery and checking | Tendai delivers stock and does the checking himself | Delivery confirmation by the owner is a strong control, provided dispatched units in the system match what Tendai loaded |
| Existing records | Inventory records stock received and a sales record kept on a phone, described as records kept on the phone | Opening balances for the system should come from that phone sales record totals at cutover, captured as counted opening stock rather than edited history |
| Acceptable loss | A 3 percent loss is acceptable | Weekly physical count variance beyond 3 percent should flag for owner review. Whether the same 3 percent should tighten the per batch yield band is a decision for Tendai, because normal batch variation may exceed it |
| Physical counts | No one currently counts physical stock on a routine | A weekly count pair needs to be assigned, ideally Elvis with a second person, comparing against the owner update balances |
| Daily update timing | The update follows the sales record rather than a fixed clock time | Elvis sends the copied owner update after the day sales record is complete |

## Physical flow mapped to system records

| Stage | System record | Main fraud point | Control now in place |
|---|---|---|---|
| Raw baobab bags in storage | Harvest record with kilograms, bag count, grade and payout | Inflated intake weight collecting excess payout, or bags removed before weighing | Bags arrive in standard 50 kg bags, so the form shows expected kilograms from the bag count beside the weighed kilograms, the owner update flags any record differing by more than 5 percent, a field coordinator captures weight and cannot see payout amounts, and processing admin cannot create sourcing records |
| Mixers | Processing batch with raw kilograms in and sachets out | Output undercounted so packaged stock can be skimmed, or raw usage overstated to hide missing bags | Vault limit rejects processing above available raw stock, yield outside 8.5 to 11.5 sachets per kilogram is flagged anomalous, and an anomalous batch now cannot save without a written variance reason that is stored with the batch |
| Packaging machines and labels | Sachets produced plus audited label print jobs | Unrecorded packaged units or repeated label prints | Production printing requires an approved template, a scanned sample before multi copy runs and a reason for reprints, with operator, product, barcode, size and copies recorded |
| Finished storage and dispatch | Consignment with dispatched, sold and returned spoiled units | Vendor sales underreported while stock leaves the factory | Only the distribution role creates consignments, the server rejects any consignment where sold plus returned exceeds dispatched, and the daily update shows vendor stock held as dispatched minus sold minus returned |
| Write offs and adjustments | Immutable inventory movements with reasons | Stock written off on paper while units remain sellable | Write offs require a reason, movements are append only in the server inventory, and balances are reconciled against movement totals |
| Offline capture on the factory device | Queued sync payloads with idempotency identifiers | The same batch posted twice after reconnecting | Showing offline work is safe on the device, idempotency keys make resubmission return duplicate instead of creating a second record, and the server stamps the acting user from the session rather than trusting the device |

## The Tendai daily update

The Today workspace now ends with an Owner daily update panel. It shows raw kilograms received today, sachets produced today, vendor stock held and harvester payouts total for roles allowed to see payouts. It lists anomalous batches with expected sachets, actual sachets and the variance in units, plus the recorded reason or a warning that no reason exists. It raises integrity flags when the raw pulp balance goes negative, when the finished sachet balance goes negative, when a consignment records more sold and returned than were dispatched, and when records are still waiting to sync. The raw and sachet balances in the digest are computed without clamping at zero, because the dashboard stock figures clamp at zero for display and would otherwise hide the exact negative balance that signals phantom processing or unrecorded intake.

Elvis can copy the update as plain text from the factory device and send it to Tendai through whatever channel they already use. The text respects field permissions, so yield variance detail and payout totals only appear for roles that may read those fields in the ledger panels.

## Controls added on 11 December 2026

Anomalous processing batches now require a variance reason of at least 8 characters in the interface and the server schema recomputes the yield band from the recorded weights, so removing the warning in the browser cannot bypass the rule. The reason is stored on the server batch record through both the direct batch route and the offline sync route. The owner daily digest and its integrity flags are covered by unit tests, the server rule is covered by integration tests, and both behaviours are covered by browser tests on phone and desktop projects. The full suite at the time of recording was 112 unit and integration tests passed plus 27 browser tests passed with 1 intentional skip.

## Residual risks and decisions still needed

The system records counts that people enter, so it cannot prove a physical bag count by itself. Bag count is now recorded on every intake against the standard 50 kg bag weight, with the expected kilograms shown at capture and any record differing by more than 5 percent flagged in the owner update. That makes a bag removed before weighing visible as a kilogram gap the same day, although a short filled bag and a missing bag can look similar until someone recounts the storage stack.

Weekly physical stock counts still need a named owner pair, ideally Elvis counting with a second worker present and Tendai comparing the count against the system balance in the daily update. Cash handling at vendor level is outside the current records and should be minimised or receipted separately, because the system tracks units sold rather than cash received at the vendor. Label stock that is preprinted outside the system, such as rolls purchased before Akudha printing, should be counted like finished stock until it is used under an audited print job.

The honest claim for this system is deterrence through attributable records, separated duties and fast variance visibility. A worker or manager who knows that every anomalous batch needs a written reason, that the owner sees the variance in units the same day, and that negative balances cannot hide behind a clamped dashboard figure has far less room to steal quietly. Physical counts and owner review remain the human controls that close the remaining gap.
