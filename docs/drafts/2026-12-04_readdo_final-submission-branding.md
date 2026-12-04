# Readdo — Final Branding and Submission Polish

## Objective

Make Readdo feel like a cohesive, intentional product in preparation for the Kiroween 2026 submission.

Communicate the product's purpose, its Google Reader inspiration, and its philosophy of intentional reading through a small number of presentation and copy changes.

## Constraints

- Preserve the existing minimalist, Google Reader-inspired interface.
- Reuse existing typography, colors, components, and layout conventions.
- Do not introduce new dependencies or functionality.
- Do not modify existing authentication, feed processing, database structures, or reading behavior.
- Avoid unnecessary refactoring.
- Minimalism and restraint are deliberate product design decisions.

## 1. Login page

Enhance the existing login page with the following content, retaining the current authentication functionality.

**Eyebrow (small, understated):**

THE READER, RESURRECTED.

**Primary headline:**

Read what you want.
Then be done.

**Supporting copy:**

An old-school RSS reader for a better relationship with the internet. Follow your favorite sources, read what's new, and get on with your day.

**Below the authentication area:**

No algorithm. No endless feed. Your interests. Your limits.

Include the existing Readdo wordmark and a visible link to the About page.

Keep the page compact and uncluttered. Do not create an elaborate marketing landing page.

## 2. About page

Create a publicly accessible `/about` page. It should be readable without authentication.

Use a simple editorial layout with a comfortable reading width, left-aligned text, generous paragraph spacing, and the existing brand styling.

Use the following approved copy:

### Bringing a little of the old internet back.

There was a time when keeping up with the things that interested you on the internet was simple. You chose the people and publications you wanted to follow, and when they published something new, it appeared in your reader. Google Reader was many people's favorite wat to do this.

After Reader, came the feed. And with it, we gave up two important things. We surrendered our agency to algorithms that decide what we should see. And we lost our limits: where once we could finish reading, now we can scroll forever in search of the perfect dopamine spike.

Readdo is a modest alternative. Choose your own sources. Read what's new, in chronological order. Save a few thoughts about what you've read, if you'd like. And when you're caught up, go *do* something.

I was inspired to build Readdo by the Kiroween 2026 Resurrection Challenge, which invited developers to bring dead technology back to life. Google Reader struck me as one piece of old technology that didn't deserve its [early grave](https://killedbygoogle.com/).

But this isn't just an exercise in nostalgia. I believe there's something worth preserving in some of these old design choices, and that perhaps we should be more deliberate about what the tools we build today optimize for.

I'd like to see more technology that helps us do what we set out to do, and is perfectly happy to let us leave when we're done. That's readdo. 

### Navigation

- Make the About page accessible from both authenticated and unauthenticated interfaces.
- Provide an intuitive way to return to the reader or login page, as appropriate.
- Link “early grave” to https://killedbygoogle.com/.
- Link “Kiroween 2026 Resurrection Challenge” to https://kiroween.devpost.com/.

## 3. Caught-up state

When the user has finished reading their unread queue, display:

**You're all caught up.**

Go **do** something.

Style the word “do” using the same blue and emphasis as the “do” in the Readdo wordmark.

An understated checkmark is appropriate if consistent with existing UI conventions.

Do not include recommendations, suggested articles, discovery prompts, engagement mechanisms, or celebratory animations.

Ensure that this state is distinct from loading, error, and initial onboarding states. A new user who has not subscribed to any sources should still receive appropriate onboarding guidance.

## 4. Brand consistency and housekeeping

- Preserve the existing lowercase, two-tone Readdo wordmark.
- Ensure consistent wordmark usage across public and authenticated pages.
- Ensure a recognizable, brand-consistent favicon is present.
- Check page titles and public-facing metadata.
- Add appropriate Open Graph metadata for sharing the public site.
- Remove or hide any visible nonfunctional feature placeholders. Do not remove working functionality.

Suggested public page title:

Readdo — Read what you want. Then be done.

Suggested meta and social description:

An old-school RSS reader for a better relationship with the internet. No algorithms. No endless feed. Just reading.

## 5. Acceptance criteria

- [ ] A first-time visitor can immediately understand what Readdo is and why it exists.
- [ ] Existing authentication continues to work unchanged.
- [ ] The About page is publicly accessible and contains the approved copy.
- [ ] About page navigation works in both authenticated and unauthenticated contexts.
- [ ] The caught-up state appears under the correct conditions.
- [ ] Loading, error, and new-user states remain distinct and functional.
- [ ] Branding is consistent across the application.
- [ ] Public page titles, favicon, and sharing metadata are present.
- [ ] Changes remain responsive across supported viewport sizes.
- [ ] Existing reading, source management, notes, and keyboard shortcut functionality remain unaffected.
- [ ] Existing tests and production build pass.

## Implementation approach

Inspect the existing codebase and relevant specs before implementing. Reuse existing components wherever practical.

Keep changes narrowly scoped to presentation, static content, navigation, and metadata.

If an existing implementation conflicts with these requirements, identify the conflict before making substantial architectural or behavioral changes.

Do not expand the scope beyond these requirements.