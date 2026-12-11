# Akudha 10x Upgrade Record

Date of measurement is 11 December 2026. Every number in this record comes from a command that was run in this workspace. Anything that still needs people, hardware or credentials is listed as open at the end and is not claimed as done.

## What 10x meant here

10x did not mean rewriting Akudha. The codebase already had four frontend releases and a production server in place, so a rewrite would have destroyed working value. The 10x target chosen here is compounding leverage in the places that multiply every future change.

Speed for a field device multiplies every visit. Proof multiplies every future edit, because a regression caught in CI costs minutes while a regression caught by staff during stock work costs trust. One interaction navigation multiplies every working day, because the jump menu removes tab hunting between tasks.

## Baseline measured before changes

The entry HTML preloaded five JavaScript files totalling 595.1 KB. That total included the 125.7 KB motion vendor and the 66.5 KB barcode vendor on every landing page visit, even though neither is needed to read the public site. Unit tests passed with 103 tests. Type checking passed. The production build passed. Browser tests passed with 3 tests on desktop Chrome only, with no phone viewport, no keyboard journey and no overflow check.

## Changes shipped

Route panels now load on demand through React lazy and Suspense. The landing page, inventory, sourcing, processing, distribution, operations, regional analytics and the traceability strip each download only when their route opens. The barcode label maker loads only when the label action opens in inventory. The administrator AI panel loads only inside Operations.

The public path no longer uses the motion vendor. LandingPage and ProductRangeSection now use a small native Reveal component built on IntersectionObserver and CSS transitions. The sign in overlay uses a CSS entrance animation instead of AnimatePresence. Reduced motion users see content immediately because the global reduced motion rule and the reveal rule both force the visible state.

The operations shell gained a jump menu. The header button and the Control K shortcut open a searchable dialog listing only the workspaces the signed in role may access. Typing filters the list, arrow keys move, Enter navigates and Escape closes. The dialog follows the combobox pattern with an active descendant so screen reader users hear the highlighted destination.

A bundle budget guard now protects the win. The script scripts/check-bundle.mjs reads dist/index.html, sums the preloaded entry JavaScript and fails the build if the total exceeds 360 KB or if motion vendor or barcode vendor returns to the entry preloads. The guard runs in npm run verify and in GitHub Actions CI after the build step.

Browser proof expanded under Release 5. Playwright now runs a desktop project at 1440 px and a phone project at 390 px. The new ten-x spec covers landing overflow at four widths, a keyboard only sign in, the jump menu journey, a field coordinator permission boundary, reduced motion visibility and a real inventory receive movement that writes a receipt. A screenshot script captures the landing page, operations home and inventory from the production preview build for visual inspection.

Screenshot inspection caught one real defect that automated assertions missed. At 390 px the hero paragraph ran over the bright bottle label and lost contrast. The small screen gradient and image position were strengthened so phone text sits on near solid dark while the desktop composition stays unchanged. The captured phone screenshot was rechecked after the fix.

## Measured result

| Measure | Before | After | Why it matters |
|---|---|---|---|
| Entry JavaScript preloaded | 595.1 KB | 293.6 KB | Less download and parse time on low bandwidth Android devices before first paint |
| Entry index chunk | 188.8 KB | 79.2 KB | The shell people land on is lean while heavy routes load on demand |
| Motion vendor in entry preload | Present at 125.7 KB | Absent | Landing reveals now cost a native observer and CSS instead of a library |
| Barcode vendor in entry preload | Present at 66.5 KB | Absent | Label rendering code downloads only for staff who print labels |
| Unit tests | 103 passed | 112 passed | Business logic stays protected during the split |
| Browser tests | 3 desktop only | 27 passed and 1 skipped across 28 executions on 2 projects | Release 5 gate needs phone, keyboard and permission proof |

Entry JavaScript fell by 301.5 KB, which is a 50.7 percent reduction against the measured baseline. Total application JavaScript did not disappear, because the label maker and ledger panels still exist. The win is that nobody pays for code their current task cannot use, and the bundle guard stops the regression from returning silently.

## Ten GitHub skill repositories studied

Star figures below come from the HotSkills leaderboard and skills.sh install counts found during web research on 11 December 2026. They are attention signals, not proof of fit, so each repository was judged on what its method contributes to a production inventory system holding real stock data.

| Repository | Signal | Borrowed for Akudha | Rejected and why |
|---|---|---|---|
| mattpocock/skills | 342.6k stars, top of the leaderboard | Small composable skills and a diagnose loop that reproduces before fixing, which became the failing bundle guard before any code changed | Owning the whole process through spec tooling, because Akudha already has production plans and gates that work |
| obra/superpowers | 334.8k stars | Brainstorm before coding, red then green verification and proof before completion claims, which became the guard first sequence and the Release 5 suite | Full subagent driven orchestration for this slice, because one accountable reviewable change set is safer for stock and auth adjacent code |
| affaan-m/ECC | 319.2k stars | Research first, security awareness and token discipline for the agent harness | Installing the full harness, because a large always on context load duplicates existing operating rules and costs tokens on every task |
| NousResearch/hermes-agent | 269.2k stars | The closed learning loop translated into automation here, meaning the bundle guard in CI and the screenshot script repeat the check without relying on memory | Self modifying skills during production work, because Akudha changes need human review before they touch operations |
| multica-ai/andrej-karpathy-skills | 239.4k stars | Think before coding, simplicity first, surgical changes and goal driven execution with verifiable criteria, applied as no API, database or auth changes in this slice | Nothing rejected, because the four principles match the existing engineering rules |
| DietrichGebert/ponytail | 207k stars | The ladder that asks whether code needs to exist, whether the platform already provides it and whether a dependency earns its weight, which removed the motion vendor from the public path | Deleting the motion library entirely, because the ledger panels still use it well and removal there would be churn without user benefit |
| anthropics/skills | 205.8k stars | Progressive disclosure, where instructions and code load only when the task arrives, translated into lazy route chunks and on demand panels | Copying example skills wholesale, because Akudha needs its own domain skills for stock, labels and sync rather than generic examples |
| nextlevelbuilder/ui-ux-pro-max-skill | 161k stars | Explicit UX reasoning before styling, applied as 44 px targets, visible focus, combobox semantics and reduced motion in the jump menu | Importing a searchable style database, because Akudha already has a settled design token system from Releases 1 to 4 and needs consistency over novelty |
| vercel-labs/agent-browser | 1.8M installs on skills.sh | Act on the accessibility tree and verify each step with a fresh observation, applied through role based Playwright assertions and overflow checks that fail loudly | Depending on a global browser CLI in CI, because the repo already runs Playwright in its pipeline and one tool is enough |
| ComposioHQ/awesome-claude-skills | 81k stars and more than 1000 listed skills | Search the catalogue before inventing, which confirmed native IntersectionObserver and CSS were the right existing tools before any new code was written | Adding a new dependency from the catalogue, because this slice proved the platform primitives already solve the landing reveal problem |

The shared pattern across all ten is discipline before generation. Reproduce or measure first, prefer the smallest mechanism that the platform or the codebase already provides, make success criteria numeric and then verify in a real browser. That pattern, more than any single feature, is the 10x multiplier being installed here.

## Factory fraud control addendum

A factory visit on 11 December 2026 set the operating context for daily use. Elvis manages the Icelolo factory floor with 10 workers and will be the primary user, recording bag intake, mixer batches and packaging counts, while Tendai owns the business and needs a same day view without hunting through tabs. The full mapping of physical flow to records, role separation and residual risks is in ICELOLO_FACTORY_CONTROLS.md.

Three controls shipped with this addendum. Raw intake now records bag count against the standard 50 kg bag weight confirmed from the factory, with expected kilograms shown at capture and intake records differing by more than 5 percent flagged in the owner update. Anomalous processing batches now require a variance reason in the interface and the server schema recomputes the yield band from recorded weights before accepting the batch, with the reason stored on the batch record. The Today workspace gained an Owner daily update panel that quantifies yield variance in units, shows vendor stock held, and flags negative raw or sachet balances, impossible consignments and records still waiting to sync, with a copyable text update for Tendai that respects field permissions for payout and yield detail.

## How to run the proof

Run npm run verify for type checking, unit tests, the production build and the bundle guard in one command. Run npm run test:e2e for the browser suite on both projects. Run npm run build and then npm run screenshots to regenerate visual proof under test-results/10x.

## Honestly still open

Physical printer calibration and scanner acceptance still need the target printers and scanners in hand, so no claim is made here. Off workstation backup scheduling still needs a storage destination, retention decision and a named restore owner. Application monitoring and alert ownership still need a provider choice and credentials. The operating day pilot still needs staff time across roles. These items remain tracked in PRODUCTION_READINESS_PLAN.md and were not disguised as complete.

The next highest value slice after this record is the linked traceability chain from harvest through processing batch into the finished product lot, because the frontend plan states those identifiers stay independent until the backend stores source links. That work changes data contracts, so it should start with its own spec, migration plan and concurrency tests rather than being folded into a performance slice.
