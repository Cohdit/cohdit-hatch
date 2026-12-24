# Changelog

## 0.0.66 — time on its own, and a misuse list (2026-12-24)

- The scorecard now shows how long Hatch worked without you, beside the minutes you gave it.
- Tools for your own computer are now tested by running the finished program, the way you would.
- Before building, Hatch writes down who might misuse your idea. The builder and the security check work from that list.

## 0.0.65 — builds start again, and Hatch learns who catches what (2026-12-24)

- Fixed: every build stopped in seconds with "Built 0 of 0 things". Hatch's own safety check refused the builder's
  and the runner's first step, reading their instructions. Each may now read its own instructions and nothing more.
- Hatch keeps a record of every problem found in what it builds and who found it: a fixed check, a reviewer, you, or
  someone using the app. It stays on your computer. Nothing new is sent anywhere.
- For each message you type, Hatch keeps its length and a few fixed labels. Never your words, and never a summary.
- `hatch.js problems` prints four numbers: who caught the problems, how many got past every check, how many could
  be made impossible, and how many messages led to rework.
- Safer tools for your own computer: a program the builder runs can no longer move any branch or change git's own
  settings and hooks, and "share it" installs from a clean copy of the reviewed work, never from stray files.
- What lands is exactly what was reviewed: work that changed after the reviewers read it is set aside.

## 0.0.64 — safer tools for your own computer (2026-12-23)

- A tool for your own computer stays there. Hatch no longer makes a private online copy of it.
- Files already in your folder are never committed for you. The build stops and says so.
- "Share it" asks before it puts anything on your computer for good, and shows what will run. A no runs nothing.
- The builder's programs are given none of your keys or sign-ins.
- A program the builder adds to its own list counts only after a reviewer has read the change.
- The checks Hatch keeps come from the reviewed version of the project, and a run cannot rewrite them.
- For every idea: the builder can no longer reach Hatch's own settings under another spelling or from a folder
  inside the project, and it can call only its own part of Hatch, never a share or the idea.

## 0.0.63 — Hatch builds tools for your own computer (2026-12-23)

- Hatch is not only for websites. An idea that runs on your own computer is agreed as one, with no hosting to choose.
- The problem picks the technology. Nothing is fixed up front: the first step of the build sets the project up with
  what suits your whole list, and a reviewer judges that choice.
- The project's own checks run before every change is kept. Once setup is done, Hatch holds its own copy of them, so
  a later step cannot weaken them.
- The builder can run the project's own programs by name, and nothing else.
- A tool only you will use skips the landing page. There are no strangers to ask.
- "Let me try it" opens nothing for a tool like this; it gives you the checklist and how to start it.
- "Share it" keeps it on your computer and puts nothing online.

## 0.0.62 — Hatch pushes you toward real users (2026-12-22)

- When a stage has gone on too long, Hatch ends with one line telling you to move on: after five sittings shaping an
  idea, two changes to a page that is not live, three drawings of a mock-up, five things built and untried, or three
  things tried and not shared. It never stops you; ask for another round and you get it.
- While your landing page is live, "how's my page doing" gives the day, the count, how many sign-ups a day you still
  need, and how many people to send the link to today.
- A mock-up that says too much never reaches you. Hatch counts the words on every screen (heading 8, button 3,
  description 20, screen 150) and sends it back to the designer, up to three times, before you see it.
- A correction about every screen ("no pop-ups about other people") is kept on your computer and applied to every
  later mock-up and landing page, for every idea. "What are my rules" lists them; you can drop any.
- Before building, Hatch runs your project's checks on the code as it stands. If they already fail, that is fixed
  first, so a new thing is never blamed for an old fault.
- A new idea is kept in the project you are working in, not in a separate Hatch folder.
- The scorecard counts the stops that were Hatch's own fault, apart from yours.

## 0.0.61 — a build keeps going, and Hatch counts your time (2026-12-20)

- "Build it" builds the whole list, not the next ten. Say a number ("build 3") to build fewer.
- A build no longer stops part-way and waits for you to say "continue". It ends when everything is built, or when
  everything left needs you.
- When everything left needs you, Hatch says what it is waiting on. It no longer starts a build that can finish nothing.
- Answer what a thing was waiting on and the build starts again with it. Add to your idea and it is built. Finish
  trying and what you found is fixed. You no longer say "build it" or "fix the bugs" for these.
- The scorecard shows your own time: your minutes, minutes for each finished thing, how many of your messages only
  kept the build going, and how long the work waited on you.
- To count that, Hatch notes when you send a message and how long it is. It never keeps what you wrote. The notes
  stay in your project, beside the build history.

## 0.0.60 — prove people want it before it is built (2026-12-07)

- A new step between the interview and the mock-up: "make my landing page". Hatch writes one page that pitches the
  agreed idea, opens it for you to change, and on "put it live" publishes it in your own hosting as its own project,
  with the sign-ups going to a private store in your account.
- Nothing is drawn or built until 20 people sign up within a week of the page going live. "How's my page doing" shows
  the count, the visits, what people said they would use it for, and what to do next; the emails are saved on your
  computer only.
- Everyone who signs up gets an email confirming it ("You're on the list for <your idea>"), sent through Cohdit, so you
  need no email account or web address of your own. The sign-up is saved even if the email cannot be sent.
- After a week below 20: change the page (the week starts again), build it anyway (recorded on the idea), or drop
  it. Ideas agreed before this version are not stopped.
- Setup no longer says it can't find Node in the background when Node is reached through a link on your PATH, as
  common installs do.

## 0.0.59 — an easier summary after a build (2026-12-06)

- What is left after a build is a list instead of one long sentence: grouped by why (needs your decision, only you
  can fix, reached the cost limit for one thing, stopped on a problem), a count on each, one thing a line, three at
  most, then "and N more"; "status" has the rest. The things that wait on those are said plainly.
- The share of your weekly Claude limit is one shorter line; "Each thing" shows only when more than one was built,
  one thing a line.

## 0.0.58 — only idle app servers are stopped (2026-12-05)

- Hatch now tells an idle app server from one in use, instead of going by age. In use: a browser tab or anything
  else is connected to it, its project changed in the last two hours, your try is open, or it started in the last two
  hours. Only one with none of those is idle.
- "How's my memory?" lists idle servers and, apart, the ones in use with why. Say "stop the idle app servers" to stop
  the idle ones; one in use is never stopped.
- When memory is short, Hatch stops idle app servers on its own at the start of a build or a try, and when it
  throttles a build, and says which in one line.

## 0.0.57 — the commit check tests the right app (2026-12-04)

- The check of the development server before a commit could test the wrong app: looking for a server already open
  for the project, it took the builder's own shell command (which named the project folder and "/dev/null") for one,
  assumed port 3000, and checked whatever answered there. Builds stopped on things that were fine. A server now
  counts only when it is the framework's own development server for that very folder, on the port it really listens
  on; otherwise the check starts its own.
- "How's my memory?" lists app servers the same way, with the ports they really use.

## 0.0.56 — app servers left running, found and named (2026-12-04)

- "How's my memory?" now lists every app server still running on the computer, whoever started it, with its project,
  port, how long it has run and the memory it really holds. That counts what was pushed out to disk: a development
  server two weeks old showed 400 MB and held 6 GB, and three forgotten ones held 12.5 GB of a 16 GB computer.
- Say "stop the old app servers" to stop the ones running more than a day. Hatch never stops one you did not ask it to.
- The status-line warning now says what to ask: "⚠ Memory nearly full: ask Hatch "how's my memory"".

## 0.0.55 — Hatch watches this computer's memory (2026-12-03)

- Your status line now warns you, in a few words, when the computer is running short of memory ("Memory tight:
  Hatch builds one at a time", or "⚠ Memory nearly full: close windows you are not using"), and says nothing while
  it is fine. Your own status line stays as it was.
- The measure is macOS's own: how much pressure memory is under and how full the overflow space on disk is, not
  only how much is free. A computer showing 41% free was minutes from "out of application memory".
- Builds throttle themselves: with memory short, a build makes one thing at a time from the start, and one that is
  already making several drops to one when memory tightens, and says so.
- Ask "how's my memory?" for where it stands, what is using it (Claude windows, app servers, your browser) and the
  quickest thing to close.

## 0.0.54 — Hatch cleans up after itself and keeps memory in check (2026-12-03)

- A try app nobody is using (open more than a day, or whose project is gone) is stopped when a try or a build
  starts, in every project on the computer. Each is a whole development server, about half a gigabyte, and forgotten
  ones held ports and memory for weeks. The next "let me try it" starts it again.
- How many things a build makes at once now follows the memory that is free when it starts, not the computer's
  total: other Claude sessions and app servers open beside a build nearly ran a computer out of memory. Close what
  you are not using and Hatch builds more at once.
- The heavier checks (the development server, the pictures for the reviewer, a test run on the code from before a
  change) take turns across lanes, so their extra memory is one check's at a time.
- Hatch's own tests stop every app they start, and their stand-in server stops itself: twenty were left holding
  ports 3002 to 3024.

## 0.0.53 — a try list you can get through; a build that says why it stopped (2026-12-03)

- "Let me try it" after a day of building no longer prints every check of every thing. It shows at most five things
  that need your eyes (one you failed before, one no browser test could prove, a check that used a stand-in, a
  device check), two short lines each, with the same complaint once. Everything Hatch already saw work in a
  browser is one line to glance at: say "the rest are fine". The next five show once you answer.
- When a build ends, it says what is left on the whole list and why: how many more it can build ("keep building"),
  or that what is left waits on you (a decision, a permission, a cost limit), so "keep building" is said only when
  it would build something.
- A push GitHub turns away for good (a change to the project's GitHub automation without the permission for it, a
  protected main line, the wrong account) is no longer called "the shared copy kept changing" and rebuilt on every
  "build all". It is set aside once, with the real reason and what fixes it.
- Signing in to GitHub now asks for permission to change the project's GitHub automation too; "connect github" when
  already signed in adds it.
- A weekly-limit range whose two ends round the same ("0.2–0.2%") is said as one number.

## 0.0.52 — checks you can trust: the app as you meet it (2026-12-03)

- Before every commit, Hatch now opens the app the way you try it (the development server) on a computer and a
  phone. It checks that the page answers, its scripts start, the page's own security setting blocks none of them, and
  nothing in the top bar sits on top of something else. Until now the checks only ran the built app on a computer:
  three built apps passed every test while their buttons did nothing or the page was blank where the person tried
  them. If your own try is open, the check uses it instead of starting a second server.
- A test written again after the builder started must fail on the code from before the thing. A test that passes
  there proves nothing and is not taken. A second test that passes before anything is built is not taken either:
  the thing is built without one and says so.
- When a reviewer says a browser test may pass without the thing working, the tester rewrites it (once) before the
  thing lands. Before, it only reached you as a warning.
- The reviewer now sees pictures: the thing as built, on a computer and a phone, beside the mock-up you signed off.
  A clear difference in look, a missing logo or a squeezed phone screen goes back to the builder.
- When a newer check changes what you want (press and hold where you used to tap), the tester may bring the
  finished thing's test up to date, instead of the two stopping and waiting on you.
- The try list says when a check used a stand-in (an email, an AI) so you try that part for real, and it reminds you
  what you said last time when a thing was built again after a failed try. Status marks those things too.
- The builders' rules now say: a fallback for a missing service says so on the screen, sample data is marked as
  sample and never spends money or decides for you, and your examples are never treated as the app's data.

## 0.0.51 — honest weekly figures; fewer wasted tries; more lanes (2026-12-03)

- The weekly-limit figures were far too high (thousands of percent). Every open Claude window draws its own status
  line, and an idle one keeps showing an older, lower figure; each jump between them was counted as use. Now only
  the highest reading in a week counts, the recorder writes a line only when it rises, and builds measured by 0.0.50
  are ignored. Builds that run at the same time are measured together, so two projects building at once no longer
  each claim the whole rise.
- A thing that waits on your answer, or stopped twice the same way, is not picked up again until something changes:
  you answer or change the idea, or a thing it waits on is finished. Before, one could be tried again every run,
  only to stop with "same blocker as last time". Naming it ("try the strategy tab again") still tries it as it is.
- Extra lanes link your app's settings files (`.env.local` and the like) from your own copy, so sign-in and paid
  services work there too and an idea no longer has to build one thing at a time. Only files git ignores are
  linked; nothing is copied and Hatch never reads them.
- When Hatch turns down a builder's report or a tester's test and asks again, the reason is kept in the record.

## 0.0.50 — builds that keep moving (2026-12-02)

- What opens the most work is built first: a thing many others wait on (signing in, the main list) gets a builder
  before one nothing waits on, so builders are not left idle behind it.
- While the builder works, it checks only its own thing in the browser, and a failing check is not run twice. Each
  try is much faster, and stays fast as the app grows. Before a thing lands, every browser check still runs, with a
  second chance for a flaky one, so nothing it breaks elsewhere gets in.
- A later review round checks that what it asked for was fixed, and asks for more only when a person would be
  hurt. Work whose checks all pass is no longer set aside over new small points each round.
- On a Claude plan, Hatch shows how much of your weekly Claude limit the work takes: each build ("This build used
  about 6% of your weekly Claude limit"), each thing in it, the things left in "status", and the whole list before
  "build all", against what is left of your week. It learns the rate from your own builds, so it fits your plan;
  until it has measured one, it says only where your week stands. Setup adds a small recorder in front of your status
  line to read the limit; your status line looks the same. "hatch limits off" takes it out.
- A thing set aside because something on your computer is in the way (a setting, a table to make) is not tried again
  on its own: it waits for you, and builds again when you say so.

## 0.0.49 — take a thing off the list (2026-12-02)

- Say you no longer want a thing, or that a new one replaces it, and it comes off the list and out of the "still to
  build" count, even if a build already started it and set it aside. A thing being built right now, one already built,
  or one another thing waits on stays, and you are told why.

## 0.0.48 — more things built at once on a computer with more memory (2026-11-30)

- How many things a build makes at once now follows your computer's memory: one per 4 GB, up to 8. A 16 GB computer
  can take 4, a 32 GB one 8. The default stays 3.
- Say "build 5 at once" (or "back to normal") to change it. Asking for more than your computer can take changes nothing
  and says why.

## 0.0.47 — status in four lines (2026-11-29)

- "Status" puts what is left to build in its first line as a count ("22 of 29 built, 6 still to build") and lists only
  what needs you: your answers, things set aside and why, checks on your device, things to try. "Status all" still lists
  everything.
- "Not shared yet" shows only once something has passed its try.

## 0.0.46 — a status and a build summary you can read at a glance (2026-11-28)

- The summary at the end of a build is a few lines: how many things were built, anything set aside or not finished and
  why, and what to do next. Finished things are no longer listed one by one, each with how to check it; "let me try it"
  walks you through those. The product and technical views still list them.

- "Status" is grouped by what you do about each thing: your answer needed, still to build, to check on your device, set
  aside. Built things are a count ("15 of 19 built"), not one long line each. Say "status all" to list them; the test
  numbers for each thing stay in the product and technical views.
- While a build is fixing something, status says which thing and why: fixing "X" after its checks failed.
- A thing set aside because its change clashed with another built at the same time now says so, instead of "needs
  something else built first". "Build all", and the second pass at the end of a run, put it back on the list.

## 0.0.45 — cost limits that fit, keep finished work, and are yours to change; builds spend less (2026-11-28)

- The default cost limit is now about 10 dollars for each thing and 50 for each run, up from 5 and 15. An ordinary thing
  costs about 2 to 5 dollars on the strongest model, so the old limit stopped finished work. Ideas you already have move
  to the new limits too, unless you set your own.
- "Build all" builds all. Things set aside earlier for a reason a fresh try can get past go back on the list without
  you asking. Before it starts, a short "Before you go" note says how many things are left and roughly what they'll cost.
  It also says what could still stop them, such as a thing running close to its cost limit (with the words to raise it)
  or a question only you can answer. Then it starts straight away, with no question.
- The cost limits are yours to change. Say "remove the cost limit", "raise the cost limit to 20 dollars" or "what are
  the cost limits". Hatch never changes them on its own.
- A thing that reaches its cost limit just as it is finished is now kept, not thrown away. A thing you send back to be
  built again gets a fresh allowance, instead of being stopped by what the last attempt spent.
- Builds spend less. The reviews (the main checker and the security, privacy, cost and rules reviewers) and the runner
  that drives each thing use Sonnet 5.5. The builder, the tester, the advisor and the designer use the model you chose
  for your session, every time. Say "which models" to see this, or "use Opus for the reviews", "put the builder on
  Sonnet" or "back to the defaults" to change it. The builder no longer breaks its own finished work to watch
  a test fail. A long answer from the advisor is shortened instead of stopping the thing.

## 0.0.44 — the first mock-up comes closer to right, so you ask for fewer changes (2026-11-27)

- Tell Hatch the look you already have, like an app you're replacing, your brand or your other apps. The mock-up then
  starts from it: your colours, type and logo.
- Before you see a mock-up, Hatch checks it for the changes people ask for most. Lists are drawn at their real
  size, and everything on screen says what it means. A whole card is clickable, not just its name.
- Every screen in the mock-up is reached by using it, the way you will use the app. There's no list of links to
  screens you can't otherwise get to, and no link to a screen that isn't drawn. Every screen also fits a phone's width.
- Several changes in one message are redrawn together, in one go.

## 0.0.43 — you see a mock-up of every screen, and sign it off, before anything is built (2026-11-26)

- Before anything is built, you see it. Once you agree your idea, Hatch draws a mock-up of every screen, using your own
  words and examples, and opens it in your browser. Tell it what to change until it's right, then sign it off. Nothing is
  built before you do, and every builder then builds to what you signed off.
- The mock-up is drawn with Anthropic's design guidance, which setup now adds for you.
- When you add something big to an idea later (a new screen, a new area, a new way of doing something), Hatch draws just
  that first; you can skip it. A small change, like a button or a label, is built straight away with no mock-up.

## 0.0.42 — the loop holds its cost limit mid-thing, a questioned test goes back to the tester, a whole idea is agreed at once (2026-11-26)

- Status knows whether a build is really still working. Hatch's own agents leave a heartbeat on every step they take,
  so a builder quietly working for a long time still shows as working, and a build whose session was closed shows as
  stopped within about twelve minutes instead of saying "Working now" for twenty. Nothing about how things are built
  or checked changes.
- A build that stopped part-way, often because you stopped it yourself, is no longer called "stopped unexpectedly".
  Status says where it was and that "build all" carries on from there.
- The cost limit for one thing now holds while it is being built, not only between rounds. Once a thing has cost about
  five dollars at list prices, the builder is stopped at its next check and the thing is set aside for cost.
- When the builder is sure a browser test asks for more than your check does, the tester looks at the test again and
  either rewrites it or explains why it is right. If they still disagree, the thing waits for you to decide, with both
  sides written down. Before, the thing was simply set aside.
- The first conversation about an idea now takes the whole idea, up to forty things. Before, it stopped at eight and
  the rest had to be added afterwards.

## 0.0.41 — every check you agreed has its own browser test (2026-11-26)

- A browser test is only accepted when each of your checks has a test named after it, word for word. A check with no
  test is sent back to the tester, so nothing you asked for goes unproven without Hatch saying so.
- The tester is told whether your idea remembers anything, and no longer tests that things are kept when it does not.
- The list you try from now shows your own checks, word for word, and says for each thing whether Hatch already proved
  it in a browser. The line about test counts is gone at the plain level.
- A thing that is set aside gets one fresh start, with what stopped it, once everything else is built; what waited on it
  is then built too. A thing gets three rounds of fixing, and stops when it has cost about five dollars at list prices.
- The reviewer reads the browser test beside your check. A test that proves less than you asked is flagged on the try
  list, so you know which thing to look at with care.
- Before the read-back, the list is reviewed once for checks nobody could verify.

## 0.0.40 — Hatch checks each thing in a real browser before you do (2026-11-26)

- A new idea gets browser checks. Before each thing is built, a tester writes a test of it from your own checks; the test
  must fail first, because the thing is not there yet. The builder never sees that test and cannot change it, and its work
  is only kept once the test passes in a real browser, along with the test of every thing finished before.
- A skipped test counts as failed, and one that fails and then passes is not a pass.
- When a test does not pass, the builder is told the thing, the check, what the browser saw and what it may touch.
- The builder cannot change how the checks run either: the test settings and the project's scripts are put back, a test
  it switches off is refused, and work it commits around the checks is set aside.
- Hatch's own settings inside an idea change only through Hatch. The builder, the tester and the runner are each held to
  their own job by the permission hook.
- A thing nothing on a screen shows is built on its own tests as before, and is marked as having no browser check.
- Ideas started before this version build exactly as they did. Nothing changes until the matching content is out.
- The first build of a new idea downloads one browser, once per computer.

## 0.0.39 — no terms to agree to inside Hatch (2026-11-25)

- The terms are accepted once, on the Hatch site, before your key is issued. Inside Hatch there is nothing to agree to:
  "I have an idea" no longer asks, the read-back no longer carries a terms line, and "build it" never stops over terms.
  "Read me the terms" still prints them.
- Removed `idea terms-agree` (added in 0.0.38) and the stop for changed terms.

## 0.0.38 — when the terms change, you agree in place (2026-11-24)

- If the terms move on after you agreed to them, "build it" now says so ("The terms have changed since you agreed to them"),
  and "read me the terms" then "I agree" carries on with the same idea. It no longer sends you back to "I have an idea".

## 0.0.37 — a newer set of terms never stops a build (2026-11-24)

- "Build it" on an idea you had already agreed to refused with "I can't start building until you've agreed to the terms"
  whenever the terms text had moved on. Now only an idea agreed to an *older* version is asked again; one agreed to the
  current or a newer version builds.

## 0.0.36 — the try list is easier to read (2026-11-24)

- Each thing on the list is now a numbered block with a blank line between: the title, "Try:" (what to do and what you should
  see) and "Tests:" (what was added and how much of its code the tests run).
- Lines are no longer cut off after about 100 characters; they run to about 170 and are cut at a word only past that. Titles
  run to 64.
- A `<name>` in a note shows as `[name]`, so it is not mistaken for markup and lost on the way to the screen.

## 0.0.35 — build numbers the server refuses are dropped (2026-11-23)

- A build-numbers line that Cohdit refuses for good is dropped instead of retried on every later build. One it could not store
  yet is kept and tried again.

## 0.0.34 — anonymous build numbers, only if you say yes (2026-11-23)

- After a build finishes, Hatch asks once whether it may share anonymous numbers about it (how long, how many things finished,
  tokens and cost, first-pass rate, tests and cases covered) so Hatch can be improved from real builds. It is off until you say
  "share my build numbers", and "don't share" turns it off again.
- "What do you send" prints exactly what would go for your last build. It is numbers and fixed labels only: never your idea,
  titles, words, code, file names or errors. A check refuses to send anything that is not on the list.
- The numbers carry a random id made for this alone, not your key or your computer's id. A failed send is kept and retried
  and never slows or stops a build.
- "Scorecard" or "how did the build go" shows the build scorecard in plain words.

## 0.0.33 — which kinds of case a thing's tests cover (2026-11-22)

- Each built thing now says how many kinds of case its tests cover, out of the ones that apply to it: normal use, nothing
  there, smallest and largest, wrong input, something failing, and speed. "Cases tested 2 of 5, missing: wrong input,
  something failing." A kind that cannot apply (no list, so no speed) is left out of the count, so a small change is not
  marked down.
- The builder tags what its tests cover and the reviewer takes off any it cannot find a test for. Where no review ran, the
  line says "builder's own count". It is a judgement, so it is shown and never blocks a thing.

## 0.0.32 — the coverage is of the lines a thing wrote, counting every test (2026-11-22)

- The number beside a built thing is now the share of the lines that thing wrote which the whole test suite runs, old tests
  and new together ("2 new tests; all tests together run 100% of its lines"). Before, it was the coverage of whole files,
  which a few old, untested lines in the same file could drag down.
- It needs a line report from the test run. New projects get it, and the next build in an older project adds it once and
  commits it ("Hatch: record which lines the tests run"). Things built before then show the new-test count only.

## 0.0.31 — see what is left, with the proof; control how long a build runs (2026-11-22)

- `status` leads with what is left to build and what is waiting on you: a count line, then the things still to do, the
  ones held for you and the ones built and waiting for your pass. What is finished and tested is a count; say "status all"
  to list it.
- Each built thing waiting for your pass shows its proof, in `status` and on the try list: how many new tests its change
  added, and how much of the code it touched those tests cover ("4 new tests, 92% of its code covered", or "no tests of its
  own"). Things built before this show nothing.
- Say how long or how much a build may take: "build for 2 hours", "build 5 for an hour", "build all, up to $10". Hatch stops
  picking new things when the time or the spend is up, finishes what it has in hand, and says which limit it reached. Before,
  "build all" had no limit of either kind.

## 0.0.30 — add as many changes as you like (2026-11-22)

- "Add to my idea" no longer has a limit on how many things a project can hold. The limit of eight was meant for the first
  interview, but it counted every thing ever added, built or not, so a project with a few things built answered every
  small addition with "That's two ideas. Which first?". It now applies to the first interview only.
- Adding to an idea is quick capture. A small change (a button, a field, a line of text) goes on the list at once with no
  questions; a bigger one gets one or two questions; where a request could mean two things, Hatch takes the smaller and says so.

## 0.0.29 — a thing's state lives in one place (2026-11-22)

- The list no longer stores a state. Every thing used to be saved as "queued" and never changed, so anything that read the
  file saw built things as still to do. What happened to a thing is now only what the record of builds, tries and set-asides
  says; a thing with no record is queued, and a state an older version wrote into the file is ignored.
- Rewording a thing in "add to my idea" now checks that record: a thing already built is refused ("add a new thing instead").
  Before, the check read the stale field and let it through.
- Status now also shows the question a held thing is waiting on, where before it had no record of it.

## 0.0.28 — "status" works, and new features have a clear home (2026-11-22)

- `status` is a real command and a skill. Hatch's own messages told you to say "status", but nothing answered it, so Claude
  guessed from the project's plan file, where every thing still reads "queued". It now prints where things stand from the
  record of what was built, tried and set aside, and says what to say next. Also answers "where are we", "what is left",
  "why did it stop".
- "Add to my idea", "can it also…", "I want it to…" and "a new feature" go to the idea skill, which adds the change to the list.
  The README says so: a change is the idea skill, a bug is fix.

## 0.0.27 — try again, and a push that fails once is tried again (2026-11-21)

- `build retry`: a thing that was set aside goes back on the list when you ask to try it again, and the builder is told what
  stopped it last time.
- When three lanes claim things at the same moment, a push to the shared copy that fails is tried twice more before the run
  stops with "couldn't reach GitHub", and the refusal's own words are shown.

## 0.0.26 — lanes no longer crash on the same thing (2026-11-19)

- Two build lanes that reached for the same thing at the same moment crashed the later lane. It now skips what another lane
  on the computer has just opened and takes the next thing, or waits.

## 0.0.25 — speed is measured, not claimed (2026-11-19)

- A thing with a list screen reports what its test measured (how much the list sends, at how many rows). The tech scorecard has a
  new line 8: each measurement, anything over 100 KB marked, and "not measured" when nothing reported one.

## 0.0.24 — fewer repeats, and a project that learns (2026-11-18)

- A bug found twice in different words (two reviewers, or a reviewer and a person's report) is filed once. A bug that was fixed and
  comes back is filed again, not swallowed as a twin of the old one.
- When a thing is set aside, the reason is kept in the project (the newest eight), and the next builders read it in their brief
  under "Learned on this project", so one project's mistake is made once. A format slip or a merge clash teaches nothing and is left out.
- `status` says what to do about a set-aside thing: the builder's own words when it needs you to decide, give access or fix
  something on your computer, and "waits for X" when it is held up by another.

## 0.0.23 — a thing that needs another waits for it (2026-11-18)

- The interview can now record that one thing needs another first (a thing for signed-in people needs the sign-in). An
  unknown name, a thing waiting on itself or two things waiting on each other is refused with a plain reason.
- A thing whose need was set aside is not started. Before, nothing could record this, so each of them was tried and set aside in
  turn; one blocked chat thing took nine others with it. `status` now says "waits for <thing>, which was set aside".
- `idea change` can add a thing that waits on one already there, or edit what a queued thing waits on.

## 0.0.22 — a second lane can read its own folder (2026-11-18)

- A builder working in a second lane lives in a side copy under `~/Hatch/.work`. Hatch already let it edit and run there, but
  not read, so it was stopped by a permission question (or, with nobody to answer, built nothing and the thing was set aside).
  Reading and searching inside a project folder now needs no question. Secrets files, `.git` and anything outside a project
  still ask.

## 0.0.21 — a fresh helper for every thing (2026-11-18)

- A build now hands each thing to its own helper (`runner`), which takes it from the pick to the script's decision in a
  fresh context: it calls the script, sends the work to the builder and the reviewers, and returns only what the script said.
  Before, the main conversation carried every report in and out for every thing, so it grew heavier with each one and a
  build cost about twice what it should. The main conversation now only starts the run, hands out things and closes it.
- Cost the helper spends counts as coordination in the scorecard, so the orchestrator share stays comparable.
- Needs this version: the build instructions on the server now ask for the helper, and an older plugin is told to update.

## 0.0.20 — the builder knows what the review will check (2026-11-17)

- Every thing's brief now has a "Built in from the start" section: the security, privacy and cost rules the reviewers check,
  by their ids, with how to build each one. The rules that always apply come first; a rule behind a gate (personal details,
  payments, uploads …) comes only when the person said yes to that gate. Before, only the reviewers saw them, so the builder
  wrote code that the review then sent back; a real project lost two things to exactly that after two review rounds.
- A baseline that cannot be read leaves the section out; a build never fails for it.

## 0.0.19 — the software leader is an agent like any other (2026-11-15)

- Hatch builds with your own Claude model by default. No agent comes with a Hatch key; the software leader is
  added from Ten Years like any other knowledge agent, and an idea uses it only when it is one of yours
  (`experts use software-leader`). Its values, calls and rules then shape the brief, the advisor, the checker
  and the lenses exactly as any other agent's do.
- `leader` prints the software leader when you have it; without it, one line says how to add it. `--expert`
  still prints any agent you own. The plugin no longer fetches `data/leader`.
- "<agent> isn't available right now, so this build goes on without it." (was "…uses the software leader alone").

## 0.0.18 — file a bug, then fix all (2026-11-14)

- `report add` said back as filed: "Bug filed: <title>." and "N bugs waiting. Say "fix all" when you want
  them fixed." (or "That bug is already on the list."). Reports pulled from the live app keep their own line.
- Words: "bug: …" files one (several in one message, one each); "fix all", "fix the bugs", "fix 3 bugs"
  fix them; "scan it" looks for more (was "fix the bugs"). The scan's summary now ends at "fix all".

## 0.0.17 — build all, build a few, fix all (2026-11-14)

- `build open --items N|all` and `--only bugs|things`: the person says how much a run takes on. "build it"
  is the next 10 things, "build all" everything left, "build 3" three, "fix all" every bug and nothing
  else. A count counts from when it is said; a run with one has no dollar stop. Without either, the
  project's caps bound the run as before (now 10 things by default).
- Lanes open only as many as the run will take.
- Builders no longer see token counts or dollar estimates in the build digest or status; the developer
  level still does, and the scorecard is unchanged.
- Lesson limits raised: a gist may be up to 350 characters (was 180), carry up to 10 tags (was 6) and a
  detail of up to 1,000 characters (was 600).
  Only the bank check uses them; installed plugins read longer lessons as they are.

## 0.0.16 — knowledge agents beside the software leader (2026-11-13)

- The software leader stays on for every key. Other knowledge agents a person subscribes to on Ten Years
  join their ideas; the plugin keeps no list of them (content kind `expert`, any slug of the right shape;
  the server says what a key owns).
- `hatch.js experts`: what the person has and could add (`--json` for the playbooks). `experts offer <slug>`
  offers one agent once per idea, recorded in spec.json `offered` before the link is asked for, and prints
  the offer with a link that subscribes in two clicks. `experts link`, `experts manage` (billing page).
- Five free questions per agent before subscribing: `experts ask <slug> --return -` (answered by Cohdit; the
  agent's knowledge is never downloaded). The last answer carries the link.
- `experts check` after a purchase: an offered agent now owned joins the idea (spec.json `experts`).
  `experts use|stop <slug>` by hand, never during a build.
- Builds: each agent the idea uses adds its calls and the rules that match the thing (12 at most across all
  agents) to the maker's brief, the matching rules to the checker, and all of it to the advisor. An agent
  that cannot be had is left out with one line at `build open`; the build goes on with the leader.
- `leader --expert <slug>` prints an owned agent's knowledge, for `ask`.
- A refused agent (`not_owned`) drops only its own cached copy.

## 0.0.15 — up to three makers at once (2026-11-13)

- "Build it" runs up to three makers at once (`caps.lanes`, default 3, never more), one thing each,
  never more than there is to build. The lead is the project folder; the others are lanes: side copies
  under `~/Hatch/.work` with their packages installed, opened by `build open` (`lanes=` on stderr).
- One run, one digest: every lane writes the same run, and only the lead saves the ledger.
- Finished things reach main one at a time through the gate: replayed onto the current main, checked
  again, pushed only as a fast-forward.
- A clash there (the same lines, or checks that fail combined) builds the thing again once on the
  current main, its first version kept and handed to the maker, and the run drops to one lane.
- `build next` may answer `next=wait` (a lane sits out a round while others finish what it needs);
  `build narrow` drops to one lane by hand (used when Claude's usage limit stops an agent).
- Caps (things per run, budget) count the whole run. Without a shared copy on GitHub, one lane.
- Usage is matched to the thing a prompt names before the folder's branch, so each lane is charged its own.
- Content: deploy the new build playbook with this release. It also works with an older plugin (no
  `lanes=` means one lane).

## 0.0.14 — the software leader decides (2026-11-13)

- Builds are decided against the software leader: the owner's whole knowledge, fetched from Cohdit as
  data `leader` (values, trade-off calls, limits, every rule by area).
- Every maker brief carries `## How Cohdit decides` (the values and calls), before the lessons.
- The advisor carries all of it and answers as the leader. The checker and each lens carry the rules of
  their own areas, on a build and on a scan.
- `hatch.js leader [--for <reader>]` prints it; the new `ask` skill uses it to answer the person's own
  questions about building software. The interview reads its part when shaping the first version.
- Nothing breaks without it: when the leader cannot be fetched, the sections are left out.
- Order: deploy the content first (it adds `ask` and `leader`), then release this plugin.

## 0.0.13 — the try list is short (2026-11-12)

- The try standard, at every level: each thing on the list is a short title (48 characters at most;
  the tech level adds its id) and one line of how to try it, at most 100 characters. The line is the
  first sentence of the maker's note that is not about wording, else the first check. Before this,
  every check and the maker's whole note were printed, and a list of nine things ran to a page.
- A maker that drafted wording sets `words: true` in its report; the list names those things once, in
  one line at the end. An older note that says so in its own words counts too.
- A bug from a report is titled with the first sentence of what the person saw, cut to 60 characters,
  not the first 80 characters of a pasted error. Their words stay whole in the bug's check.
- Content must be deployed after this release: the maker's instructions now ask for a one-sentence
  `try_note` and `words: true`.

## 0.0.12 — builds start from this computer; reshaped lists keep clean ids; work is never deleted (2026-11-11)

- `build next` starts each thing from this computer's main line. Commits the person made and never pushed
  (a reshaped list, say) are pushed first. Before this, the build started from the GitHub copy and could
  pick up an old list.
- After `idea reopen`, a reshaped list never reuses an id the ledger has seen. A thing sent back unchanged
  (same title and checks) keeps its id and history; everything else gets a new id. Before this, the new
  ITEM-001 to ITEM-003 inherited the old ones' set-aside marks. `idea change` and reported bugs take the
  next free id too.
- A maker's report is no longer refused over a side note: a test path, finding, decision or try note
  that does not fit is left out and named on stderr. A bad decision type was the last such refusal.
- A thing set aside after its work was committed keeps that work on `kept/<branch>`, here and on GitHub
  (hint `kept=`). Before this, the branch was deleted.

## 0.0.11 — agreed ideas can change; maker reports are forgiven (2026-11-08)

- `idea change` adds to, edits or records decisions on an agreed idea without a second yes; `idea reopen`
  sends it back to the interview. Anything else on an agreed idea is refused with `reagree`.
- A maker's report is normalised instead of refused: a test path may contain `[id]` and `(group)`
  (Next.js routes), several test files keep the first, and a long decision choice becomes a short slug.
  The brief now states these limits. Before this, a finished thing could be set aside for its report alone.
- The fixtures check compares files, not empty folders, so it passes on a fresh checkout.
- Content must be deployed after this release: the new playbook text calls `idea change` and `idea reopen`.

## 0.0.10 — the thin client (2026-10-31)

Hatch becomes a thin plugin: its playbooks, agent briefs and data come from Cohdit at run time with the
person's access key (the site repo's `docs/THIN-CLIENT.md` is the contract).

- `scripts/lib/api.js`: `fetchContent`, a cache at `~/.hatch/cache` (fresh for 10 minutes, served for 24
  hours when Cohdit cannot answer, never after a 401, 403 or 404, all of it deleted on a 403), `setKey`, `keyStatus`,
  and `HATCH_DEV_DIR` to read the content from a folder instead.
- `hatch.js content skill|agent|data <name>` prints the text with the plugin's path filled in, or one
  line for the person and exit 1. `hatch.js key set <key>` and `key status`; neither prints the key.
- Every skill and the maker are their frontmatter and a three-line stub that fetches the playbook. The
  setup stub asks for the key first: without one it could not fetch its own playbook.
- Every data reader goes through the client. Each script loads the data once at its start; the usage
  hook stays silent when it cannot.
- A hung Cohdit costs one wait: a request with a cached copy to fall back on gives up after 5 seconds,
  and for a minute after a failure the cache is served without asking.
- The six read-only agents are stubs too. They have no Bash, so `build` and `fix` fetch their bodies and
  write `agent-<name>.md` beside the brief, with the rules they check; `roles=` names the folder.
- The suite passes with `data/` removed and the content fetched with a key (`H.ready()` loads it for
  in-process tests).
- `data/` is still in the plugin until the end-to-end test passes; `remember` writes the bank in the
  content folder (`HATCH_DEV_DIR`).
- `check.sh` runs the playbook and data checks against `HATCH_DEV_DIR`, defaulting to the sibling site
  repo's `hatch-content/` and skipping the playbook checks without it.

## 0.0.9 — the owner's lessons, four lenses, the fix run (2026-10-29)

Delon's lessons on building software (L-001 to L-019, `data/lessons.json`, said with "remember …") and
the five changes that make them true in the run rather than stated.

- `hatch.js remember add | set | drop | list | show`, `lib/lessons.js`, the `remember` skill: one lesson
  per call, a gist under 180 characters, readers (maker, checker, dream, maintainer), tags that make it
  ride only with a thing whose own words carry one, a cap of 24 per reader per brief. Every maker brief
  carries a `## Lessons` section; the interview reads its own.
- The gate enforces the pyramid and the 80% floor: the scaffold adds `@vitest/coverage-v8`, `npm test`
  writes `coverage/coverage-summary.json`, `config.json` gets `coverage_min: 80`, and `build commit`
  refuses under it with the lower of lines and branches (`VERIFY.cov`). The maker names the test that
  proves each check (`criteria[].test`).
- Four lenses at the gate (`data/lenses.json`): `checker` (bugs), `lens-security`, `lens-privacy`,
  `lens-cost`, dispatched at once by the build skill after the maker's report, chosen by the risk
  signals (the change kind, dependencies, the rules attached as personal | money | uploads | messaging |
  content, paid packages, secrets, the network); a low-risk change still goes straight to the gate.
  `build checked <ITEM> --agent <lens>`; one `REVIEW{agent}` and `RETURN` per lens; the gate waits for the
  last; every must-fix reaches the maker's brief with its lens named.
- The advisor: the maker may return `verdict: consult` once per thing with a role (architect, tester,
  analyst, owner, security, privacy, cost) and a question; `hatch:advisor` answers from a consult file;
  `build advised` puts the answer in the brief and the maker carries on (`ROUND{cause:consult}`). A
  second question is `BLOCKED{ambiguous}`.
- The fix run: `hatch.js fix open | found | close | every | due`, `report add | pull`, the `fix` skill.
  Reports from the scaffold's `/report` page (saved to a private blob store in production, made by share;
  to `.cohdit/reports/` on the person's computer) and the four lenses over the whole project become
  bugs on the list (`kind: bug`, appended, never re-numbering); "build it" fixes them from a brief that
  says so, failing test first. `fix every <days>` is the person's schedule; `build open` says when a
  check is due.
- Roles: each skill names the hats it wears; every item carries which lens raised it (`lens: product |
  technical`).

## 0.0.8 — share it (2026-10-28)

The one yes and the deploy, built after a fifth five-persona simulation (page: Share It, Five Ways) and
five rulings, all as recommended: one line before the yes, printed by the script, naming the likely
address and what becomes public (the app; the code and anything typed into it stay in the person's
accounts); no extra warning when a gate is on; nothing asked about who gets the link first, the digest
says it; a failed publish is one stop with the build log and the next phrase, never a second attempt in
the run; share stops on changes Hatch did not make, as build does.

- `scripts/lib/share.js` and `hatch.js share open | go | wait | later`: the gate (a live build, nothing
  built, something untried hands off to try, a dirty tree, the publishing tool and its sign-in, team
  membership), the run, the question once per project (`DECIDE publish live`; a no is `not_yet` and the
  question returns), one production deploy through the tool with `--create-if-missing` (the only
  non-interactive way to make a project; it links the folder too), `DEPLOY building`, a bounded wait
  (eight minutes, repeatable with `wait`, so no call runs past Claude Code's limit), `DEPLOY ready` and
  `URL_SHARED` with the production address, or the build log as the blob and `STOP connector`. The
  project is named after the GitHub copy, suffixed only when that name is taken in the person's scope,
  and recorded in `config.json` `connectors.vercel` so a second computer deploys to the same project
  without a `.vercel` folder. The deployment's own address, protected by default, is never handed back.
- The share digest: the Live line, "Still to check at that link" for device checks, "Not fixed yet" for a
  thing whose try failed and is not rebuilt, "Something wrong? Say "let me try it"", the retry phrase
  after a failed publish, "Say "share it" when you're ready" after a no. Fixtures `shared` and `declined`
  with goldens for every view; the publish decision's templates branch on the choice (a no used to
  render as "Publish approved."); `URL_SHARED` plain says "send it to whoever should try it first".
- Team hosting made real: `doctor.probe` knows `vercel_team` and `gh_org` (they threw "unknown
  capability" before), `idea agree --hosting team --team <slug>` writes the scope (it used to copy the
  placeholder "<team slug from the tool's list>" into config), share passes `--scope`.
- `.vercelignore` (`.cohdit`, `.env`, `.env.*`) in the scaffold and written by share when missing: the
  ledger and any secrets file never travel with a deploy (the tool reads no `.gitignore` and its default
  list skips `.env.local` only). usage.js resets its checkpoint on `share open`; the permission hook adds
  `--session` to share calls. `build.js stopBefore` takes lead records, so a stop can carry its CHECK.
- `skills/share/SKILL.md`: the walk, the yes or no in the person's words, the handoff to try, three fixed
  answers, the public address only. Docs: CONTRACTS § Share, Connectors, Hosting, footprint.
- Second pass, a fresh-eyes review: `go` checks the tree again at the moment of the deploy (a change made
  after the question used to be uploaded with the yes); the wait is bounded (two unreadable answers or
  four waits end the run with the tool's words, where a deleted deployment used to loop for a day); every
  address from the tool gets its scheme before it reaches the ledger (a bare one would have wedged the run
  on validation); `go` waits only for the minutes the call has left; a share run left open by an
  unanswered question is closed by a stop, by `build open` and by `try start`, never reported as a crash;
  `share open` leaves main alone while a try is live; the `.vercelignore` commit is checked and undone
  when it cannot land; `--team` is refused with any hosting but team, and `setup` names the teams the
  person is on (`teams=`) so dream offers one only when the tool lists it; the tool out of reach is
  `STOP{offline, name:vercel}` with its own words, not "Publishing failed"; a dirty-tree stop's blob is
  flushed into the ledger (build's too).

## 0.0.7 — let me try it (2026-10-28)

The hands-on test between build and share, built after a fourth five-persona simulation (page: Let Me
Try It, Five Ways) and five rulings, all as recommended: a failure lives in the ledger and reaches the
maker's brief, the checks stay as the interview wrote them; device checks are on the list with the
same-wifi address and never block share; the person talks and the script takes a number, an id or a
title; "pass" ends the try pointing at share, any fail points it at build; share goes ahead after a
fail and names the thing.

- `scripts/lib/try.js` and `hatch.js try start | result | pass | stop`: the folder brought up to date
  when that is safe, the packages installed when the copy never had them, the app started from
  `stack.json` `scaffold.dev` on the first free port (free means nothing answers on it, on either
  loopback address: a bind check alone missed a dev server of the person's own on `*:3000`), the
  browser opened, `TRY_START` with the list frozen in the idea's order, `TRY_RESULT` per thing with the
  person's words as the blob, the app stopped with the run, the ledger landed at every verdict. A try
  that died with the lid is picked up under the same run with the same numbers; one older than a day is
  closed as crashed; `build open` ends a live try first and `try start` refuses while a build is live.
- One status rule for everything: `lib/ledger.js itemStatus`, used by `render.js`, build and try.
  `TRY_RESULT{pass}` → tried, `TRY_RESULT{fail}` → queued again (the next build picks it and its brief
  carries "When they tried it"), a pick lapses with its run. Before this, render.js and build.js each
  derived status and already disagreed on a lapsed pick; a try result changed nothing anywhere, so a
  passed thing stayed "to try" forever and a failed one was never rebuilt.
- `render.js checklist`: the live try's address and the things left, numbered as the try numbered
  them, each with its checks verbatim and the maker's note (`.cohdit/notes/ITEM.txt`, written since
  0.0.6 and never read until now); a device check carries the same-wifi address. The try digest:
  "Tried N things: M worked, K didn't." with one line per fail and the next step. `TRY_RESULT` no longer
  says "You failed"; `STOP{app}` when the app would not start; status says "waiting for you to try it"
  during a try; the read-back says a device check is "checked when you try it".
- `lib/tools.js`: `openUrl` and `stopProcess`, the two platform facts try needs, in the one file allowed
  to know them. `usage.js` resets its checkpoint on `try start` too. The permission hook adds
  `--session` to try calls as well. Fixtures `tried` and `trying` with goldens for every view.
- `skills/try/SKILL.md`: the walk, the one allowed question ("Which one?"), the stdin shape, ends where
  the script says.
- Docs: CONTRACTS § Try and the status rule; the footprint table no longer claims build writes item
  status into spec.json (it never did; § Build said so); stale `step.js` names replaced.
- Second pass, two fresh-eyes reviews: the try's "app would not start" stop was recorded as a build run
  (`stopBefore` now takes the skill) and its details never reached the ledger (flushed and committed);
  a pid is trusted or stopped only within the boot it was started in, so a reboot never kills a
  stranger's process; the app's pid and port are saved before the wait, so a cut-off call leaves no
  orphan; a quiet try is live for a day, not twenty minutes; another computer's crashed try never shows
  as this one's list; `try start` over a paused build says so, and over a day-old one closes it first
  (`build.js abandon`, shared with `build open`); the same-wifi address is the default route's, never a
  link-local one; a resumed try in a new window gets its own usage pointer; "stop" with things
  unanswered points at trying again, not share; the "allow connections" line comes from the script.

## 0.0.6 — build it (2026-10-27)

The unattended run, built after a third five-persona simulation and five rulings (all as recommended):
a scoped permission hook so nobody is asked anything during a build; build touches GitHub only; "build
it" builds the whole first version; the maker drafts words and takes small choices instead of parking;
the gate is `build commit`.

- `scripts/lib/build.js` and `hatch.js build open | next | verify | commit | add | built | checked | close`:
  the run in the project ledger, the skeleton from `stack.json` `scaffold` on the first run, a private
  GitHub repository named after the idea (taken names get `-2`), one fresh maker per thing on `item/NNN`,
  the gate (verify, then commit only on pass), the risk tier from the diff, the checker when it warrants
  it, fix rounds with a hard limit, fast-forward merge, push, `DONE`. Resumes a run under 24 hours old
  and continues a half-built thing on its branch. Device checks are never dispatched.
- `agents/maker.md`, `agents/checker.md`: one page each. The maker's shell is three hatch.js commands;
  the checker is read-only and gets the diff as a file. The maker's report gains `refused`, `decisions`
  and `try_note`.
- `hooks/hooks.json` PreToolUse → `hatch.js allow`: approves one plain call of hatch.js, or an edit inside
  a folder Hatch created; nothing else, and deny rules still win. Nothing written to the person's settings.
- `usage.js`: recognises hatch.js calls and finds a build started from another folder through
  `~/.cohdit/active.<session>.json` (one pointer per session, `active.json` without one), so tokens are
  measured (they were not) and each session pays for its own run.
- Second pass, 2026-10-27, two fresh-eyes reviews of the build code found 24 defects; the ones that would
  have broken the first real run: the hook put `--session` before the verb, so every build call failed
  (`build` now takes the flag anywhere, the hook adds it after the verb); the hook approved anything
  written after a heredoc operator and `$(…)` inside double quotes (now refused; stdin is one quoted
  heredoc, spelled out in the skill); a side copy lost its ledger when a push lost its lease (each side
  copy now works on its own branch and replays); a claim was stale the moment it was made when main's tip
  was a day old (claims now open with a dated start commit); a run that died after picking left the item
  "building" forever (a pick lapses with its run); the maker's uncommitted edits broke the set-aside and
  leaked into the next thing or were blamed on the person (the tree is reset when an item ends; a crashed
  run's leftovers are Hatch's); "continue" in a second window opened a third copy (it finds its own); a
  claim push failing for a network reason ended the run silently (`STOP{offline}`); a done report with an
  unmet check gated as done (set aside); the GitHub repository was never retried after a run started
  signed out; the scaffold staged across volumes; a report in the wrong phase was taken twice. A
  verification pass over those fixes caught one regression of their own before it shipped: a changed
  tracked file under `.cohdit/` (the state every first run is in after the repository is created) made
  the main-line rebase refuse silently, and the next ledger push would have overwritten the shared main
  under a lease that still held. Every push of main is now refused locally unless it is a fast-forward;
  rebases autostash; a side copy that cannot land at close is kept and landed by the next open.
- `render.js`: the build digest ends "Next: say "let me try it"…" (it pointed at share), names the GitHub
  copy, shows a device check as "to check"; status lists done-but-untried things under waiting on you;
  tech digest, status and why are sentences (key=value stays in the events view).
- `stack.json`: the npm packages each option may bring in (`build add` refuses the rest) and the pinned
  scaffold command; `rails.json` carries the refusal clause for the installed plugin (lint: same as
  CONTRACTS). Caps default `items_per_run 8`.
- Many sessions, many computers, one idea (Delon: scaling is Hatch's problem, never the person's).
  Claims are item branches on the shared copy pushed with a lease; stale claims (a day) are taken over;
  the gate fetches, rebases onto the shared main, checks again and pushes with a lease; item status is
  derived from the ledger, so records never conflict; a second session on the same computer gets a side
  working copy (the permission hook passes the session id); "build <name>" fetches an idea this computer
  never saw from the person's GitHub account by topic. Nothing of it is named to the person.
- `skills/build/SKILL.md`: the walk, the two fixed answers, the refusal clause verbatim, ends at try.
- check.sh: agents one page and read-only checker; refusal clause in rails.json; scaffold dated.
- Not yet: `minutes_per_item` is recorded, not enforced; the "show me the details" stack view; Vercel
  belongs to share.

## 0.0.5 — I have an idea (2026-10-26)

The interview, built the way Delon interviews: the person talks, Hatch coaches with casual questions
drawn from their own scenes, reflects what changed, reads back once from a file. Eight rulings from the
five-persona simulation shaped it.

- `data/interview.json`: how to interview. Voice, the three openers by idea shape, the goals with neutral
  probes, the seven gates with their ask / assume-no / assume-yes words, the read-back shape, the modes
  (forthcoming, brief), an interview budget, scorecard targets. Lint: names no technology.
- `data/stack.json`: what Hatch may build with, judged by Delon's five criteria; dated facts, 90-day lint.
- `scripts/lib/spec.js` and `hatch.js idea new | set | show | agree | refuse | terms`: the draft spec is
  written from the first minute into `~/Hatch/<slug>/.cohdit/spec.json` (folder, git init, registry);
  every reflection and the read-back are `render.js spec` over it. Eight items at most; a ninth is "two
  ideas". Every item and gate carries `source: said|inferred`.
- `render.js spec`: the read-back (items in their words, not in the first version, "I'm assuming" for the
  inferred gates with "anything there wrong?", the rule line, decisions taken, open questions, name and
  folder, hosting stated with its catch, the terms line) and `--partial` for "So far: …" / "Added: …".
- Codes `ASK{goal,n}` and `READBACK{kind,items,inferred,open}` so the scorecard can measure the craft;
  `DECIDE.type` gains `stack`.
- Terms: agreed once per computer (`~/.cohdit/settings.json.terms_v`), folded into "agreed" after, re-asked
  on a version change. `TERMS.md` moved into the plugin so it can be read aloud; `docs/TERMS.md` points there.
- Hosting: stated with its catch when the story is personal; "personal or a business" only when money
  appears; a team only from the tool's list. `hosting.json` plain lines rewritten.
- `questions.json`: terms `once_per: computer`, hosting `ask_when: money`, `stack` never asked; the build
  budgets are labelled as build budgets.
- `skills/dream/SKILL.md`: the method as rails, the refusal clause verbatim, no "new chat".
- check.sh: interview.json technology lint, stack.json freshness, no skill says "new chat", dream and build
  carry the refusal clause verbatim.

## 0.0.4 — set me up, without the cliffs (2026-10-26)

A second five-persona simulation ran the setup phase against v0.0.3 as built. It found seven bugs and
two gaps that broke the plain path; this release fixes them.

- Hatch fetches the GitHub tool itself (`lib/tools.js`): the current release for this kind of machine
  into `~/.cohdit/bin`, run by full path. No download page, no admin dialog, no PATH, no restart.
- Children of `hatch.js` see PATH plus the directories installers use, so a tool installed a minute
  ago is found without a restart. `tools.js` is the one file allowed to know those paths.
- The safety net and background measuring are advisory: never `next=`, never blocking, shown at plain
  only when they fail and nothing else is left. "Everything is ready." prints when the four real
  capabilities are ok.
- Plain shows four rows (Node, Git, GitHub, Vercel); a sign-in row says who ("signed in as priya-k",
  `CHECK.who`). A re-run shows only what changed and what is left. Tech shows every check as a sentence;
  the run summary that tech used to print for setup is gone.
- `hookspath_taken` is only hinted when another tool really owns the global hooks path; the templates
  are no longer copied when the guard cannot be wired.
- The global guard hands over to the repo's own `.git/hooks/pre-commit` and `pre-push`, so a
  developer's other projects keep their hooks.
- `wait` is capped at nine minutes, under Claude Code's limit for one call; the skill repeats it and
  says "expired" only when the sign-in really has.
- `connect <what> --switch` signs the current account out and starts again, for the wrong-account case.
- The usage hook exits quietly on a computer without Node instead of failing on every call.
- `skills/setup/SKILL.md`: a "Before the script can run" section owns the one moment the script
  cannot (no Node): install Node and Git together, one restart at most. Fixed lines for "why GitHub"
  and "why does it keep asking". Ten minutes for the setup call.

## 0.0.3 — set me up (2026-10-26)

The first thing you can say. Shaped by a five-persona walkthrough of the "before Hatch" step and
thirteen things that go wrong in it.

- `scripts/hatch.js`: the one script every skill calls (`setup | doctor | wait | connect | level`), so a
  single Claude Code permission covers all of Hatch. stdout is `render.js` output for the person;
  stderr is `key=value` hints for the model.
- `scripts/lib/doctor.js`: capability checks (`node git gh gh_auth vercel vercel_auth guard hook_path`)
  through one runner, fakeable with `COHDIT_PROBES` so tests never touch the machine. The publishing
  tool runs through `npx`, so there is nothing for the person to install for it.
- Setup fixes what it can itself: the settings file, the global secret guard (never taking over a
  hooks path another tool owns), a git identity from the GitHub account once signed in.
- Setup never asks how to talk. Plain is the default; "talk to me like a developer" (or "a product
  person", "plainly") changes it. `hatch.js connect` starts a sign-in in the background and relays the
  one-time code; `hatch.js wait` notices when a tool or sign-in arrives, so there is no "done" to type.
- The machine ledger: a setup run goes to `~/.cohdit/ledger/runs/`, validated like every other event.
- `skills/setup/SKILL.md` (≤ 100 lines): the walk, one capability per message, the install route left
  to the model for the machine in front of it.
- README: "Before you start" names the plans that include Claude Code and warns about plan limits; the
  two install lines are pasted one at a time; the trust lines (no passwords stored, your accounts) sit
  before the install. The tech level is redefined as plain sentences with technical terms, not
  key=value; prose budgets become plain 1 / product 2 / tech 3.
- `check.sh`: every skill must go through `hatch.js`; the enum-restating lint uses fixed strings.
- Install is one line: `/plugin install hatch --marketplace Cohdit/cohdit-hatch` (Claude Code 2.1.275+),
  with the two older lines kept as a fallback. Maintainer notes move to `docs/MAINTAINERS.md`; the README
  is for the person who builds. Marketplace descriptions rewritten for that reader.

## 0.0.2 — tokens first, dollars derived (2026-10-25)

Hatch cannot know what a person is billed (a subscription is a flat fee; the API is metered), so it stops
talking as if it did.

- Tokens are the headline everywhere usage is shown: `status`, `digest`, `score` and the budget stop.
  The scorecard splits them by kind (input, output, cache read, cache write) so the estimate's basis is
  visible, and its per-item, per-stage, orchestrator-share and rework figures are in tokens.
- A dollar figure appears only beside the tokens, as "≈ $X at API list price" with the date of the price
  list; plain says "roughly $X at Claude's public API prices". When a model has no price there is no
  estimate at all — never $0.00 — and the trust gate names the model.
- `prices.json` carries `date`; `check.sh` fails when it is older than 90 days. `RUN_START` records the
  date so re-pricing history is visible.
- *spent*, *spend* and *bill* join the banned-word lists for plain and product; the goldens enforce it.
- `render.js score --json`: `cost` becomes `tokens` + `est` (with `basis` and `prices_date`);
  `status --json`: `spent_usd` becomes `tokens`, `est_usd`, `prices_date`.
- README and TERMS say the same in plain words: the one thing Hatch uses up is your Claude plan, and what
  you pay depends on that plan, not on Hatch.

## 0.0.1 — Phase 0, plumbing (2026-10-25)

The ledger exists before any verb does.

- `data/codes.json`: 26 event codes with closed field types (no string type), enum-checked at write
  time, each with a template per level of language — `plain`, `product`, `tech`. Each level has a
  banned-word list and each view a line budget, both enforced by tests, so mechanism, operating
  systems and owner-dependent steps never leak to a reader who did not ask for them. `RUN_START`
  records the operating system; `DECIDE` records terms acceptance, the hosting choice, and whether
  the person decided or Hatch took a default on their behalf.
- `data/questions.json`: which decisions may reach the person at which level, how each is shaped,
  and the default taken below that level; plus how much prose the model may add per level.
- The person's level lives in `~/.cohdit/settings.json`; a project or a single call can override it.
- `usage.js` records `said` — characters of text the model showed the person — and the scorecard
  reports words per run, so verbosity is measured rather than asserted.
- `scripts/ledger.js`: `start | emit | end | flush | status | lint`, driven entirely by the code table.
  Long text goes to blobs that flush alongside the events. `flush --prune` bounds the ledger (50 runs,
  300 blobs).
- `scripts/render.js`: `status | why | digest | events | score`, two levels, a pure function of the
  ledger and `--now`. `why` explains a stopped, finished, crashed or live run from its last events.
  `score` carries the predecessor's trust gate.
- `scripts/usage.js hook`: token usage from transcripts, bound to the run's own session; exact-match
  pricing (the predecessor's prefix match silently priced `claude-sonnet-5-5` as `claude-sonnet-5`).
- `data/rails.json`: two refusals (harm; children), absolute. Seven build rules, one per interview gate.
- `data/hosting.json`: the hosting options a builder chooses from, with cost, fit and catch; the
  recommended option is free.
- `docs/TERMS.md` v1: you own what you build.
- Runtime is Node ≥ 20 with no dependencies (ported from a Python first draft so that Windows adds
  no install step). `.gitattributes` pins LF.
- Tests: fixture generator, 4 `node --test` suites, golden files for every view × level × fixture.
- CI on macOS, Ubuntu and Windows (`scripts/check.sh`).
