export type IssueSeverity = "critical" | "high" | "medium" | "low";

export type IssueCategory =
  | "Legacy / Incomplete Migration"
  | "Incomplete Personnel"
  | "Family Data"
  | "Education"
  | "Training"
  | "Posting"
  | "Peace Support"
  | "Files"
  | "Contact"
  | "Minor Missing Data";

export type Issue = {
  type: string;
  category: IssueCategory;
  severity: IssueSeverity;
  message: string;
};

const SEVERITY_SCORE: Record<IssueSeverity, number> = {
  critical: 10,
  high: 5,
  medium: 2,
  low: 0,
};

function isEmpty(value: unknown) {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

function addIssue(
  issues: Issue[],
  type: string,
  category: IssueCategory,
  severity: IssueSeverity,
  message: string
) {
  const exists = issues.some(
    (issue) =>
      issue.type === type &&
      issue.category === category &&
      issue.message === message
  );

  if (!exists) {
    issues.push({ type, category, severity, message });
  }
}

function countChildren(value: unknown) {
  if (!Array.isArray(value)) return 0;

  return value.filter((child: any) => {
    if (!child) return false;

    if (typeof child === "string") return child.trim() !== "";

    if (typeof child === "object") {
      return Object.values(child).some(
        (v) => typeof v === "string" && v.trim() !== ""
      );
    }

    return false;
  }).length;
}

function normalizeNumber(value: unknown) {
  if (typeof value === "number") return value;

  if (typeof value === "string") {
    const cleaned = value.trim().toLowerCase();

    const words: Record<string, number> = {
      zero: 0,
      none: 0,
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
      eight: 8,
      nine: 9,
      ten: 10,
    };

    if (cleaned in words) return words[cleaned];

    const parsed = Number(cleaned);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return null;
}

function isExpandedFile(file: any) {
  return file && typeof file === "object" && "filesize" in file;
}

function checkFile(issues: Issue[], file: any, label: string) {
  if (!file) return;
  if (!isExpandedFile(file)) return;

  if (file.filesize === 0 || file.type === "application/x-empty") {
    addIssue(
      issues,
      "empty_uploaded_file",
      "Files",
      "high",
      `${label} exists but the uploaded file is empty`
    );
  }
}

function checkBasicCompleteness(person: any, issues: Issue[]) {
  const requiredFields: Array<[string, string]> = [
    ["DOB", "Date of birth is missing"],
    ["Ghana_card_number", "Ghana Card number is missing"],
    ["Unit", "Unit is missing"],
    ["Rank", "Rank is missing"],
    ["Date_of_Employment", "Date of employment is missing"],
  ];

  for (const [field, message] of requiredFields) {
    if (isEmpty(person[field])) {
      addIssue(
        issues,
        `missing_${field}`,
        "Incomplete Personnel",
        "high",
        message
      );
    }
  }

  if (isEmpty(person.Phone)) {
    addIssue(
      issues,
      "missing_phone",
      "Contact",
      "high",
      "Phone number is missing"
    );
  }

  if (isEmpty(person.Email)) {
    addIssue(
      issues,
      "missing_email",
      "Contact",
      "medium",
      "Email is missing"
    );
  }

  if (isEmpty(person.Region)) {
    addIssue(
      issues,
      "missing_region_optional",
      "Minor Missing Data",
      "low",
      "Region is missing"
    );
  }
}

function checkFamily(person: any, issues: Issue[]) {
  const declaredChildren = normalizeNumber(person.Number_of_Children);
  const actualChildren = countChildren(person.Name_of_Children);

  if (declaredChildren !== null && declaredChildren !== actualChildren) {
    addIssue(
      issues,
      "children_count_mismatch",
      "Family Data",
      "high",
      `Number of children is ${declaredChildren}, but ${actualChildren} child record(s) exist`
    );
  }

  if (person.Marital === "Married") {
    if (isEmpty(person.Name_of_Spouse)) {
      addIssue(
        issues,
        "missing_spouse_name",
        "Family Data",
        "medium",
        "Marital status is married but spouse name is missing"
      );
    }

    if (isEmpty(person.Spouse_Phone_Number)) {
      addIssue(
        issues,
        "missing_spouse_phone",
        "Family Data",
        "low",
        "Marital status is married but spouse phone number is missing"
      );
    }
  }
}

function checkEducation(person: any, issues: Issue[]) {
  const education = Array.isArray(person.Education) ? person.Education : [];

  if (education.length === 0) {
    addIssue(
      issues,
      "missing_education",
      "Education",
      "high",
      "No education record exists"
    );
    return;
  }

  let jhsCertificateWithoutResults = 0;
  let shsCertificateWithoutResults = 0;
  let missingShsWithoutHigherQualification = 0;

  for (const edu of education) {
    const hasJhsCertificate = !!edu.jhs_certificate;
    const hasJhsResults = !isEmpty(edu.JHS_Result);

    const hasShsCertificate =
      !!edu.shs_certificate ||
      !!edu.SHS_Certificate ||
      !!edu.shs_results_or_cert;

    const hasShsResults = !isEmpty(edu.SHS_Results);
    const hasDegree = !isEmpty(edu.First_Degree);
    const hasPostGrad = !isEmpty(edu.Post_Graduate_Degree);
    const hasProfessional = !isEmpty(edu.Professional_Courses);

    if (hasJhsCertificate && !hasJhsResults) {
      jhsCertificateWithoutResults++;
    }

    if (hasShsCertificate && !hasShsResults) {
      shsCertificateWithoutResults++;
    }

    if (!hasShsResults && !hasDegree && !hasPostGrad && !hasProfessional) {
      missingShsWithoutHigherQualification++;
    }

    checkFile(issues, edu.jhs_certificate, "JHS certificate");
    checkFile(issues, edu.shs_certificate, "SHS certificate");
    checkFile(issues, edu.SHS_Certificate, "SHS certificate");
    checkFile(issues, edu.degree_certificate, "Degree certificate");
  }

  if (jhsCertificateWithoutResults > 0) {
    addIssue(
      issues,
      "jhs_certificate_without_results",
      "Education",
      "high",
      `${jhsCertificateWithoutResults} JHS certificate record(s) exist without JHS result data`
    );
  }

  if (shsCertificateWithoutResults > 0) {
    addIssue(
      issues,
      "shs_certificate_without_results",
      "Education",
      "high",
      `${shsCertificateWithoutResults} SHS certificate record(s) exist without SHS result data`
    );
  }

  if (missingShsWithoutHigherQualification > 0) {
    addIssue(
      issues,
      "missing_shs_results_optional",
      "Education",
      "low",
      `${missingShsWithoutHigherQualification} education record(s) have no SHS results and no higher qualification`
    );
  }
}

function checkPostings(person: any, issues: Issue[]) {
  const postings = Array.isArray(person.Postings) ? person.Postings : [];

  if (postings.length === 0) {
    addIssue(
      issues,
      "missing_postings",
      "Posting",
      "high",
      "No posting history exists"
    );
    return;
  }

  let missingUnitCount = 0;
  let missingStartDateCount = 0;

  for (const posting of postings) {
    if (isEmpty(posting.UNIT)) missingUnitCount++;
    if (isEmpty(posting.start_date)) missingStartDateCount++;

    checkFile(issues, posting.posting_ordre_file_id, "Posting order file");
  }

  if (missingUnitCount > 0) {
    addIssue(
      issues,
      "posting_missing_unit",
      "Posting",
      "medium",
      `${missingUnitCount} posting record(s) have no unit`
    );
  }

  if (missingStartDateCount > 0) {
    addIssue(
      issues,
      "posting_missing_start_date",
      "Posting",
      "medium",
      `${missingStartDateCount} posting record(s) have no start date`
    );
  }
}

function checkCourseEntries(
  issues: Issue[],
  level: string,
  entries: unknown
) {
  if (!Array.isArray(entries)) return;

  let missingTitleCount = 0;
  let missingDateCount = 0;
  let missingGradeCount = 0;

  for (const entry of entries) {
    const e = entry as any;

    if (isEmpty(e?.Course_Title)) missingTitleCount++;
    if (isEmpty(e?.DATE)) missingDateCount++;
    if (isEmpty(e?.Grade)) missingGradeCount++;
  }

  if (missingTitleCount > 0) {
    addIssue(
      issues,
      `course_${level}_missing_title`,
      "Training",
      "medium",
      `${level} has ${missingTitleCount} course record(s) without a title`
    );
  }

  if (missingDateCount > 0) {
    addIssue(
      issues,
      `course_${level}_missing_date`,
      "Training",
      "medium",
      `${level} has ${missingDateCount} course record(s) without a date`
    );
  }

  if (missingGradeCount > 0) {
    addIssue(
      issues,
      `course_${level}_missing_grade`,
      "Training",
      "medium",
      `${level} has ${missingGradeCount} course record(s) without a grade`
    );
  }
}

function checkCourses(person: any, issues: Issue[]) {
  const courses = Array.isArray(person.Courses) ? person.Courses : [];

  const summary = {
    BIII: { missingTitle: 0, missingDate: 0, missingGrade: 0 },
    BII: { missingTitle: 0, missingDate: 0, missingGrade: 0 },
    BI: { missingTitle: 0, missingDate: 0, missingGrade: 0 },
    AI: { missingTitle: 0, missingDate: 0, missingGrade: 0 },
  };

  for (const courseRecord of courses) {
    for (const level of ["BIII", "BII", "BI", "AI"] as const) {
      const entries = Array.isArray(courseRecord[level])
        ? courseRecord[level]
        : [];

      for (const entry of entries) {
        if (isEmpty(entry?.Course_Title)) summary[level].missingTitle++;
        if (isEmpty(entry?.DATE)) summary[level].missingDate++;
        if (isEmpty(entry?.Grade)) summary[level].missingGrade++;
      }
    }

    checkFile(issues, courseRecord.BIII_Results_Or_Cert, "BIII result/certificate");
    checkFile(issues, courseRecord.BII_Results_or_Cert, "BII result/certificate");
    checkFile(issues, courseRecord.BI_Results_Or_Cert, "BI result/certificate");
    checkFile(issues, courseRecord.AI_Results_Or_Cert, "AI result/certificate");
  }

  for (const level of ["BIII", "BII", "BI", "AI"] as const) {
    if (summary[level].missingTitle > 0) {
      addIssue(
        issues,
        `course_${level}_missing_title`,
        "Training",
        "medium",
        `${level} has ${summary[level].missingTitle} course record(s) without a title`
      );
    }

    if (summary[level].missingDate > 0) {
      addIssue(
        issues,
        `course_${level}_missing_date`,
        "Training",
        "medium",
        `${level} has ${summary[level].missingDate} course record(s) without a date`
      );
    }

    if (summary[level].missingGrade > 0) {
      addIssue(
        issues,
        `course_${level}_missing_grade`,
        "Training",
        "medium",
        `${level} has ${summary[level].missingGrade} course record(s) without a grade`
      );
    }
  }

  const militaryCourses = Array.isArray(person.Military_Courses)
    ? person.Military_Courses
    : [];

  let militaryMissingName = 0;
  let militaryMissingStart = 0;
  let militaryMissingEnd = 0;
  let militaryMissingGrade = 0;

  for (const course of militaryCourses) {
    if (isEmpty(course.COURSE_NAME)) militaryMissingName++;
    if (isEmpty(course.START_DATE)) militaryMissingStart++;
    if (isEmpty(course.END_DATE)) militaryMissingEnd++;
    if (isEmpty(course.GRADE)) militaryMissingGrade++;
  }

  if (militaryMissingName > 0) {
    addIssue(
      issues,
      "military_course_missing_name",
      "Training",
      "medium",
      `${militaryMissingName} military course record(s) have no course name`
    );
  }

  if (militaryMissingStart > 0) {
    addIssue(
      issues,
      "military_course_missing_start_date",
      "Training",
      "medium",
      `${militaryMissingStart} military course record(s) have no start date`
    );
  }

  if (militaryMissingEnd > 0) {
    addIssue(
      issues,
      "military_course_missing_end_date",
      "Training",
      "medium",
      `${militaryMissingEnd} military course record(s) have no end date`
    );
  }

  if (militaryMissingGrade > 0) {
    addIssue(
      issues,
      "military_course_missing_grade",
      "Training",
      "medium",
      `${militaryMissingGrade} military course record(s) have no grade`
    );
  }
}

function checkPeaceSupport(person: any, issues: Issue[]) {
  const peaceSupport = Array.isArray(person.Peace_support)
    ? person.Peace_support
    : [];

  let missingMission = 0;
  let missingCountry = 0;
  let missingDate = 0;

  for (const mission of peaceSupport) {
    if (isEmpty(mission.mission_name)) missingMission++;
    if (isEmpty(mission.country)) missingCountry++;
    if (isEmpty(mission.from) || isEmpty(mission.to)) missingDate++;

    checkFile(issues, mission.certificate_file_id, "Peace support certificate");
  }

  if (missingMission > 0) {
    addIssue(
      issues,
      "peace_support_missing_mission",
      "Peace Support",
      "medium",
      `${missingMission} peace support record(s) have no mission name`
    );
  }

  if (missingCountry > 0) {
    addIssue(
      issues,
      "peace_support_missing_country",
      "Peace Support",
      "medium",
      `${missingCountry} peace support record(s) have no country`
    );
  }

  if (missingDate > 0) {
    addIssue(
      issues,
      "peace_support_missing_date",
      "Peace Support",
      "high",
      `${missingDate} peace support record(s) have missing start or end dates`
    );
  }
}

function getIncompleteProfileScore(issues: Issue[]) {
  const coreMissing = issues.filter(
    (issue) =>
      (issue.category === "Incomplete Personnel" ||
        issue.category === "Contact") &&
      issue.severity === "high"
  ).length;

  const missingEducation = issues.some(
    (issue) => issue.type === "missing_education"
  );

  const missingPostings = issues.some(
    (issue) => issue.type === "missing_postings"
  );

  return coreMissing + (missingEducation ? 1 : 0) + (missingPostings ? 1 : 0);
}

function calculateSeverityScore(issues: Issue[]) {
  return issues.reduce((sum, issue) => {
    return sum + SEVERITY_SCORE[issue.severity];
  }, 0);
}

function groupIssuesByCategory(issues: Issue[]) {
  return issues.reduce<Record<string, Issue[]>>((acc, issue) => {
    if (!acc[issue.category]) acc[issue.category] = [];
    acc[issue.category].push(issue);
    return acc;
  }, {});
}

function getRecordStatus(actionableIssueCount: number, severityScore: number) {
  if (severityScore >= 35) return "Very Poor";
  if (severityScore >= 20) return "Needs Major Attention";
  if (actionableIssueCount > 0) return "Needs Review";
  return "Clean";
}

function getPrimaryProblem(record: {
  isLegacyIncomplete: boolean;
  actionableIssuesByCategory: Record<string, Issue[]>;
}) {
  if (record.isLegacyIncomplete) return "Legacy / Incomplete Migration";

  const priority = [
    "Files",
    "Education",
    "Family Data",
    "Peace Support",
    "Training",
    "Posting",
    "Contact",
    "Incomplete Personnel",
  ];

  for (const category of priority) {
    if (record.actionableIssuesByCategory[category]?.length > 0) {
      return category;
    }
  }

  return "None";
}

export function analyzePersonnel(person: any) {
  const issues: Issue[] = [];

  checkBasicCompleteness(person, issues);
  checkFamily(person, issues);
  checkEducation(person, issues);
  checkPostings(person, issues);
  checkCourses(person, issues);
  checkPeaceSupport(person, issues);

  checkFile(issues, person.Birth_Cert, "Birth certificate");
  checkFile(issues, person.Passport_Picture, "Passport picture");

  const actionableIssues = issues.filter((issue) => issue.severity !== "low");
  const severityScore = calculateSeverityScore(actionableIssues);
  const incompleteProfileScore = getIncompleteProfileScore(issues);

  const isIncompleteProfile = incompleteProfileScore >= 5;
  const isLegacyIncomplete =
    isIncompleteProfile &&
    person.verification_status !== "verified" &&
    isEmpty(person.Date_of_Employment) &&
    isEmpty(person.Unit);

  const baseRecord = {
    id: person.id,
    name: person.Name,
    serviceNumber: person.Service_Number,
     phone: person.Phone ?? null,
     email: person.Email ?? null,
    rank:
      person.Rank?.rank_code ??
      person.Rank?.Rank_Soldier ??
      person.Rank?.Rank_Officer ??
      person.Rank?.Rank_Civilians ??
      null,
    unit: person.Unit?.Unit ?? null,
    category: person.category ?? null,
    verificationStatus: person.verification_status,
    currentStatus: person.current_status,

    issueCount: issues.length,
    actionableIssueCount: actionableIssues.length,
    severityScore,
    recordStatus: getRecordStatus(actionableIssues.length, severityScore),

    isIncompleteProfile,
    isLegacyIncomplete,
    incompleteProfileScore,

    issues,
    actionableIssues,
    issuesByCategory: groupIssuesByCategory(issues),
    actionableIssuesByCategory: groupIssuesByCategory(actionableIssues),
  };

  return {
    ...baseRecord,
    primaryProblem: getPrimaryProblem(baseRecord),
  };
}
