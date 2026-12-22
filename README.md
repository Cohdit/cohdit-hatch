# Cohdit Hatch

Hatch the idea you have been sitting on: say it, answer a few questions, get an app your friends can open.

Hatch is for people who don't write software. You describe what you want in plain words; Hatch asks
you the questions an experienced builder would, builds it, lets you try it on your own computer, and
puts it at a free link you can send to anyone. It can always tell you what it is doing and why.

> Today, **set me up**, **I have an idea**, **build it**, **let me try it**, **share it** and **fix the bugs** work. **Status** and adding to your idea now work too. See `CHANGELOG.md`.

## Before you start

You need:

- a Hatch subscription from [cohdit.com](https://www.cohdit.com), for your access key
- an email address
- a Claude plan that includes Claude Code: Pro, Max, Team or Enterprise. The free plan does not.
- a computer you can install things on, online
- [Claude Code](https://claude.com/claude-code) installed and signed in to that account. It is a
  separate app from the Claude you may already use. There is a desktop app for Mac and Windows.

A build uses a lot of your Claude plan. Hatch tells you how much of your weekly limit each build took,
and what the rest of your list will take. On a smaller plan Claude may pause you until your limit
resets; nothing is lost, and Hatch carries on from where it stopped when you come back.

What Hatch touches: it signs you in to two free accounts you own, GitHub, where your code is kept,
and Vercel, where your link lives. It never sees or stores a password. Everything it builds is in
your accounts and is yours. While it builds, it edits files inside your idea's folder without asking you each time; it touches
nothing outside it. That folder is the project you opened Claude in, or a Hatch folder it makes for you. One exception: to read your weekly
limit, setup puts a small recorder in front of Claude Code's status line (the only place Claude Code shows
it). Your status line looks the same, and saying "stop recording my limit" takes it out. There are two kinds
of idea it will not build; see the end of this page.

## Install

Open Claude Code and paste this line:

```
/plugin install hatch --marketplace Cohdit/cohdit-hatch
```

Claude Code asks two things. First it shows where it is getting Hatch from; say yes. Then it asks how
to install; choose **Install for you**. When it says Hatch is active, type here: **set me up**

Hatch asks for your access key first; paste it from your welcome page. Then it checks what your computer can do and walks you through anything missing, one thing at a time.

<details>
<summary>If that line is not recognised</summary>

Your Claude Code is older. Paste these two lines, one at a time, waiting for the first to finish:

```
/plugin marketplace add Cohdit/cohdit-hatch
```

```
/plugin install hatch@cohdit-hatch
```
</details>

## The seven things you can say

| Say | What happens |
|---|---|
| **set me up** | Checks your computer and walks you through anything missing. Once per computer. |
| **I have an idea** | You talk, Hatch listens and asks the odd question. At the end it reads your idea back in your words, and your yes saves it as a short list of things to build. |
| **build it** | Builds the whole first version while you leave the laptop open, checks its own work, keeps a copy in your GitHub account, and tells you what's done and what needs you. Say it on any computer, in as many windows as you like; Hatch shares the work. Ends by asking you to try it. |
| **let me try it** | Opens the app on your computer with a short checklist in your own words. Say *pass*, or say which one didn't work and what you saw; that goes straight into the next build. Always before sharing. |
| **share it** | One question, then it goes live at a link anyone can open, on your own hosting account. Only after you've tried it, and only when you say yes. Says what to do if something at the link is wrong. |
| **fix the bugs** | Pulls in what people reported from the "Something wrong?" link every app has, then four reviewers read the whole app for bugs, security holes, surprise costs and privacy leaks. What they find goes on the list, and "build it" fixes it. Say "fix the bugs every week" and Hatch tells you when a check is due. |
| **add to my idea** / **can it also…** | A new feature or a change that is not a bug. Hatch asks what you want, adds it to the list with its own check, and "build it" builds it. A big change goes back through the interview. A bug is **fix**, not this. |
| **status** / **why did it stop** | Where things stand, how much Claude it has used, what is waiting on you. |
| **scorecard** / **share my build numbers** | How the builds went; opt in to anonymous build numbers (never your idea or files), or turn it off. |

## How it talks to you

Plainly, unless you say otherwise. Hatch never asks; you change it by saying so, once.

| Say | You get |
|---|---|
| **talk to me plainly** | Everyday words. No jargon, no code, the fewest possible questions; Hatch makes the small choices for you and tells you it did. |
| **talk to me like a product person** | You know how software gets made. Process words and counts; design and data choices put to you as options with consequences. |
| **talk to me like a developer** | The same short sentences, with a technical term wherever it is the clearer word. Say "show me the details" for the raw event view. |

Say "technical" or "plainly" to change just one reply. The same facts produce the same words every
time, so what Hatch tells you is something you can rely on and repeat.

## What it costs

Hatch is $40 a month: the playbooks, every update, and help from a person. Subscribe at
[cohdit.com](https://www.cohdit.com).

Hatch runs on your own Claude plan, paid to Anthropic. After every run Hatch shows the tokens it used and
what they would cost at Claude's public API prices. That figure is an estimate, not a bill. Each run stops
at a limit.

The recommended place to put your app is free. A web address, email or AI features are paid to those
providers.

You own what you build. Say "read me the terms" any time.

Two kinds of idea Hatch will not build, and will say so once, plainly and finally: anything designed to
physically hurt, threaten, stalk or harass people, and anything that sexualises or exploits children.

Maintainers: see `CLAUDE.md`.
