// Server-side integration entry points. The application owns authentication, leases and history.
export { validateSyntheticReport, assessSyntheticGround, predictSyntheticPriority } from '../backend/src/integrations/facultyModel.js';
export { processGroundAssessments } from '../backend/src/services/groundAssessment.service.js';
