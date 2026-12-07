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

## Current scope

The first change implements the monthly systematic rule for newly activated plans. The catalog still uses the original controls and final exam until the format and shared-mark work is implemented. Nothing in this change modifies published grades or deploys to the pilot.
