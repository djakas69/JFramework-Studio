export const modelGenerationProfile = {
  version: '0.1',
  basis:
    'Observed Model Explorer and reference model conventions. This profile defines the generation workflow, while a complete canonical JFramework schema remains to be established.',
  requiredSections: {
    metadata:
      'Identify the feature and mark status as candidate. Describe the declared baseline with an id, filename and sha256.',
    featureScope: 'Preserve the supplied developer scope and explicitly declared boundaries.',
    traceability:
      'Retain evidence locators and link source-specific factual claims to the envelope evidenceTraceability records.',
  },
  optionalSections: {
    useCaseModel: 'Describe in-scope use cases and actors.',
    conceptualModel: 'Represent supported domain concepts and relationships.',
    architectureModel:
      'Describe supported boundaries or components and distinguish proposed target architecture.',
    dataModel: 'Represent evidenced entities, fields and relationships.',
    userInterfaceModel: 'Represent supported views, interactions and presentation states.',
    stateModel: 'Represent evidenced states and transitions.',
    behaviourModel: 'Describe observed flows separately from inferred or proposed behavior.',
    businessRules: 'Record evidenced rules and retain unresolved conditions.',
    externalContracts: 'Record only supported contract details and identify missing evidence.',
    developerIntent:
      'Preserve explicit developer declarations and distinguish decisions that still need approval.',
    technicalFindings: 'Record technical observations and uncertainties.',
    functionalVerificationModel:
      'Outline verification scenarios or evidence needed without claiming tests ran.',
    interpretationPolicy:
      'Describe how facts, interpretation, intent and proposals are distinguished.',
    legacyModel: 'Keep supported historical elements separate from current entities.',
    sessionPolicy: 'Describe evidenced session behavior or clearly identified proposals.',
    runtimeEvidence: 'Include only actual supplied runtime evidence and its limits.',
    openQuestions: 'Preserve unresolved issues and missing developer decisions.',
    consistencyReview: 'Record contradictions or unresolved relationships.',
    implementationReadiness:
      'Describe gaps that require developer review. Generation does not establish readiness.',
  },
  conventions: [
    'Use a JSON object at the model root, with the established section names and casing. Omit optional sections when there is no supported content.',
    'Use stable, distinct string id values for candidate elements and originalId for historical identities where appropriate. Avoid ambiguous references. Keep historical elements under legacyModel.',
    'Where a model-native locator is helpful, use an evidence object with artifact set to the declared metadata.baseline.id and lines set to the original inclusive [startLine, endLine]. The envelope traceability records remain required for source facts.',
    'Mark the model as a candidate for developer review. Leave approval and implementation readiness unestablished.',
  ],
} as const;

export const modelGenerationResponseContract = {
  responseType: 'jframework-model-generation-response',
  formatVersion: '0.1',
  encoding:
    'Return one JSON object with the following fields. Use empty arrays for lists with no entries.',
  fields: {
    responseType: '"jframework-model-generation-response"',
    formatVersion: '"0.1"',
    requestId: 'string, exactly the requestId from the input',
    candidateModel: 'object, a distinct JFramework model following the supplied profile',
    evidenceTraceability:
      'array of { modelLocation: string (JSON Pointer or element ID), evidenceId: string, baselineSha256: string, startLine: integer, endLine: integer }',
    interpretationsAndUncertainties:
      'array of strings describing interpretations, uncertainty and contradictions',
    openQuestions:
      'array of strings describing unresolved questions or pending developer decisions',
    additionalEvidenceRequests:
      'array of { missingInformation: string, reason: string }. Omit unsupplied evidence IDs and report coordinates.',
    knownLimitations:
      'array of strings describing limitations of the candidate and supporting evidence',
  },
} as const;
