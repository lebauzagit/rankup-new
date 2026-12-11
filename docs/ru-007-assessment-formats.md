# RU-007: assessment formats and shared marks

## Rules for new plans

- Exactly one systematic assessment per subject and academic month. Existing activated plans keep their previous requirements and grade records.
- Mathematics, Spanish and History always require a final exam. The existing grading components remain systematic, partial and final; the format of a component is a separate field.
- Biology, Geography, Chemistry and Physics may close with an exam, a ticket-based assessment or an integrated seminar. Political Culture, Citizenship Preparation, Civic Education, English and Informatics typically use seminars and presentation or discussion of assigned work. These usual formats are not hard-coded requirements.
- An integrated seminar shared by subjects has one mark per student. The same mark applies to each participating subject in its own slot.
- Physical Education uses activities and physical performance. It retains the same 20/30/50 grading components and weights. The format changes, not the contribution of each component.

## Recommended next implementation

1. Add allowed assessment formats to the draft and activation contract without changing the meaning of the existing weighting fields. Use the existing grade and period scope. Enforce the required final exam for the three prioritized subjects in the server and database, not just in the editor.
2. Give each shared seminar a single assessment identity and an explicit list of subject slots it covers. Within a plan, require each slot to be covered only once and use a common raw score scale. Store and certify the mark once; rankings and student progress should resolve the same certified result for each linked subject and must not count the seminar again as a separate subject.
3. Preserve existing catalog rows and historical marks. Test that a pending or returned shared mark leaves every linked slot uncertified, a certificate satisfies exactly those slots, and a user from another classroom cannot read or certify it.
4. Test a synthetic cohort through plan activation, registration of marks, certification and ranking. Test alternative formats and historical compatibility separately before a pilot migration.

## Form and interaction design

- Keep grade, period and school months together. Preselect one systematic per subject and month; never make the administrator enter identical counts per month. Show a compact overview and expand a subject only when its configuration needs attention.
- Use plain labels such as «Sistemática mensual», «Parcial» and «Cierre», with their 20/30/50 weights visible. For Mathematics, Spanish and History, show «Prueba final obligatoria» as a fixed value and explain why it cannot change. In other subjects, show only the format choices relevant to the component, with an example where it helps.
- Model a cross-subject seminar as one item with a selector for participating subjects. Preview the affected subjects before activation. Make the single-score input and certification action explicit; students see the score applied to their subjects, not multiple tasks to submit.
- Show a summary of blockers before activation with links or focus to the matching field. Use inline validation for errors a user can correct and toasts for save/activation outcomes. Preserve draft input after a failed save. Preview what an activation will create without modifying historical plans.
- Validate in the browser at desktop and narrow widths, in light and dark themes and with keyboard-only navigation. Check a standard plan, a cross-subject seminar, Physical Education, and an incomplete draft using fictitious data.

## Current scope

The local branch implements the monthly systematic rule, individual assessment formats and shared final seminars. The group has one visible grade task; its certified mark satisfies the final slot of each participating subject. Historical marks are not rewritten. Apply additive database migrations before deploying the new server, and validate or rehearse against an isolated dataset first.