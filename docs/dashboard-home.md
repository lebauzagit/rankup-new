# RankUp home by role

The private home (/dashboard) uses the server-verified catalog administrator
permission and academic role. An administrator gets the administration home even
if the account also has an academic role. The sidebar follows the home role; it
does not grant or change permissions.

- **Administrator:** the existing administration RPCs provide managed classrooms,
  open enrollment, rooms without an active supervisor, and published rankings.
  The coverage bar shows rooms with an active supervisor out of managed rooms.
  The existing list limits are noted when the sample can be incomplete.
- **Supervisor:** exact counts for assigned rooms, pending enrollment requests,
  and grades pending certification. Existing row-level policies bound the
  results to the supervisor's scope; no student names or grades are returned.
- **Student:** the newest active approved enrollment and its exact test,
  certified and pending counts. Historical enrollments are not included in the
  period's progress. A student awaiting review sees a status rather than zeros.
- **No role:** onboarding and a link to start enrollment, no metrics or role
  modules. Asking to enroll is already the supported route to the student role;
  accepting an invitation alone does not assign an academic role.

Dashboard results are private and not cached. A lookup failure is not treated
as a user without a role or as an empty set of indicators. The dashboard only
reads data and does not require a database migration.
