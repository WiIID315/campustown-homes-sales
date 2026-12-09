# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```
## 2026-11-14: Add college-town and individual-sale browsing

- **Asked:** "For the website, can you allow the user to select a specific college town and look at individual entries and data?"
- **Agent produced:** Replaced the city summary table with a town selector, search field, paginated sale list, and full individual-record detail panel in `index.html`.
- **Checked or changed:** Read the data description before editing, kept `listing_id` as the record key, preserved identifier fields as text, and added HTML escaping for CSV values.

## 2026-11-14: Add sale filters

- **Asked:** "Ok next, let someone be able to filter for certain criteria as well"
- **Agent produced:** Added price range, minimum bedrooms, minimum bathrooms, sale year, and property-feature filters for garage, basement, cooling, heating, and fireplace.
- **Checked or changed:** Verified the combined filters in a browser with a 421-result test, checked the page console for errors, and confirmed JavaScript syntax and diff whitespace.

## 2026-12-09: Complete assignment question outputs

- **Asked:** "Ok, let's patch each question then, don't worry about verifying the frontend for now I can verify it."
- **Agent produced:** Updated Q2 and Q3 to show city-by-city mean/median values and both rankings, Q4 to chart every campus area's percent change, and Q7-Q9 to show all required per-city or per-month counts. Applied the valid-price scope to Q6 and corrected Q8/Q10 custom price boundary handling.
- **Checked or changed:** Confirmed embedded JavaScript syntax and clean diff whitespace. Did not perform browser verification as requested.

## 2026-12-09: Align answers with clarified grading rules

- **Asked:** "Use these rules for all graded questions unless a question says otherwise."
- **Agent produced:** Applied the inclusive $10,000-$5,000,000 valid-price scope to Q1 and Q4-Q8/Q10, retained the explicit all-row rules for Q2/Q3/Q9, and grouped cities by city and state. Added tied-result reporting and one-decimal formatting for non-price answers.
- **Checked or changed:** Cross-checked calculations against the source CSV and verified embedded JavaScript syntax and diff whitespace. Did not run browser verification, as requested.

## 2026-12-09: Break dense answer descriptions into cards

- **Asked:** "Could we also consider refactoring to make the codebase a bit cleaner?"
- **Agent produced:** Added reusable answer-grid and answer-item rendering helpers, moved Q2-Q4 and Q7-Q9 supporting details from semicolon-separated paragraphs into responsive cards, and tightened the mobile form and page sizing.
- **Checked or changed:** Verified the embedded JavaScript parses, `git diff --check` passes, browser console reports no errors, the answer grids render, and a 390px viewport has no horizontal overflow.

## 2026-12-09: Fix Q7-Q10 live filter edge cases

- **Asked:** "Ok, next is that for Q7-Q10 it seems kinda broken. Was this part fixed as well? There are a lot of blank/empty results when you filter with extremely generous settings."
- **Agent produced:** Fixed Q8 city matching to use city-and-state labels, added validation for blank or invalid bedroom and range values, corrected reversed Q8 ranges, prevented Q9 false tie claims for zero-sales years, and made Q10 budgets and bedroom limits use consistent effective values.
- **Checked or changed:** Browser-tested generous and reversed Q8 ranges, blank and exact-bedroom Q7 values, a zero-sales Q9 case, and generous Q10 settings; checking browser console and JavaScript syntax before completion.
