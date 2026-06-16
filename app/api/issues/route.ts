import { getDirectus } from "@/lib/directus";
import { analyzePersonnel } from "@/lib/analyzePersonnel";

const PAGE_SIZE = 50;

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PERSONNEL_FIELDS = [
  "*",
  "Rank.*",
  "Unit.*",
  "Birth_Cert.*",
  "Passport_Picture.*",
  "Education.*",
  "Education.jhs_certificate.*",
  "Education.shs_certificate.*",
  "Education.SHS_Certificate.*",
  "Education.degree_certificate.*",
  "Postings.*",
  "Postings.posting_ordre_file_id.*",
  "Courses.*",
  "Courses.BIII_Results_Or_Cert.*",
  "Courses.BII_Results_or_Cert.*",
  "Courses.BI_Results_Or_Cert.*",
  "Courses.AI_Results_Or_Cert.*",
  "Military_Courses.*",
  "Peace_support.*",
  "Peace_support.certificate_file_id.*",
  "Seminars_and_Conferences.*",
].join(",");

async function fetchAllPersonnel() {
  let allRecords: any[] = [];
  let offset = 0;

  while (true) {
    const response = await getDirectus(
      `/items/Personnel?limit=${PAGE_SIZE}&offset=${offset}&fields=${PERSONNEL_FIELDS}`
    );

    const page = response.data ?? [];

    allRecords = [...allRecords, ...page];

    if (page.length < PAGE_SIZE) break;

    offset += PAGE_SIZE;
  }

  return allRecords;
}

function countBy(items: string[]) {
  return items.reduce<Record<string, number>>((acc, item) => {
    const key = item || "unknown";
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
}

function average(numbers: number[]) {
  if (numbers.length === 0) return 0;
  return Number(
    (numbers.reduce((sum, n) => sum + n, 0) / numbers.length).toFixed(2)
  );
}

function compareGroup(records: any[]) {
  return {
    count: records.length,
    averageIssues: average(records.map((r) => r.actionableIssueCount)),
    averageSeverityScore: average(records.map((r) => r.severityScore)),
    incompleteProfiles: records.filter((r) => r.isIncompleteProfile).length,
    legacyIncomplete: records.filter((r) => r.isLegacyIncomplete).length,
    cleanRecords: records.filter((r) => r.actionableIssueCount === 0).length,
  };
}

export async function GET() {
  const records = await fetchAllPersonnel();

  const analyzed = records
    .map(analyzePersonnel)
    .sort((a: any, b: any) => b.severityScore - a.severityScore);

  const withActionableIssues = analyzed.filter(
    (record: any) => record.actionableIssueCount > 0
  );

  const verified = analyzed.filter(
    (r: any) => r.verificationStatus === "verified"
  );

  const unverified = analyzed.filter(
    (r: any) => r.verificationStatus !== "verified"
  );

  const issueTypes: string[] = [];
  const severities: string[] = [];
  const categories: string[] = [];
  const recordStatuses: string[] = [];
  const verificationStatuses: string[] = [];
  const primaryProblems: string[] = [];

  for (const record of analyzed) {
    recordStatuses.push(record.recordStatus);
    primaryProblems.push(record.primaryProblem);

    if (record.verificationStatus) {
      verificationStatuses.push(record.verificationStatus);
    }

    for (const issue of record.issues) {
      issueTypes.push(issue.type);
      severities.push(issue.severity);
      categories.push(issue.category);
    }
  }

  const legacyIncompleteRecords = analyzed.filter(
    (record: any) => record.isLegacyIncomplete
  );

  const incompleteProfiles = analyzed.filter(
    (record: any) => record.isIncompleteProfile
  );

  const recordsMissingContactInfo = analyzed.filter(
    (r: any) =>
      r.actionableIssues.some(
        (i: any) => i.type === "missing_phone" || i.type === "missing_email"
      )
  );

  const recordsMissingEducation = analyzed.filter((r: any) =>
    r.actionableIssues.some((i: any) => i.type === "missing_education")
  );

  const recordsWithBrokenFiles = analyzed.filter((r: any) =>
    r.actionableIssues.some((i: any) => i.type === "empty_uploaded_file")
  );

  const recordsNeedingVerification = analyzed.filter(
    (r: any) =>
      r.verificationStatus !== "verified" && r.actionableIssueCount > 0
  );

  return Response.json({
    totalChecked: analyzed.length,

    totalWithActionableIssues: withActionableIssues.length,
    cleanActionableRecords: analyzed.length - withActionableIssues.length,
    actionableRate:
      analyzed.length === 0
        ? 0
        : Math.round((withActionableIssues.length / analyzed.length) * 100),

    verifiedCount: verified.length,
    unverifiedCount: unverified.length,

    averageIssuesPerRecord: average(
      analyzed.map((r: any) => r.actionableIssueCount)
    ),

    averageSeverityScore: average(analyzed.map((r: any) => r.severityScore)),

    incompleteProfileCount: incompleteProfiles.length,
    legacyIncompleteCount: legacyIncompleteRecords.length,

    recordsMissingContactInfo: recordsMissingContactInfo.length,
    recordsMissingEducation: recordsMissingEducation.length,
    recordsWithBrokenFiles: recordsWithBrokenFiles.length,
    recordsNeedingVerification: recordsNeedingVerification.length,

    verifiedVsUnverifiedComparison: {
      verified: compareGroup(verified),
      unverified: compareGroup(unverified),
    },

    issueBreakdown: countBy(issueTypes),
    categoryBreakdown: countBy(categories),
    severityBreakdown: countBy(severities),
    recordStatusBreakdown: countBy(recordStatuses),
    verificationStatusBreakdown: countBy(verificationStatuses),
    primaryProblemBreakdown: countBy(primaryProblems),

    topIssueTypes: Object.entries(countBy(issueTypes))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([type, count]) => ({ type, count })),

    topCategories: Object.entries(countBy(categories))
      .sort((a, b) => b[1] - a[1])
      .map(([category, count]) => ({ category, count })),

    topPrimaryProblems: Object.entries(countBy(primaryProblems))
      .sort((a, b) => b[1] - a[1])
      .map(([problem, count]) => ({ problem, count })),

    legacyIncompleteRecords: legacyIncompleteRecords.slice(0, 50),
    worstRecords: withActionableIssues.slice(0, 50),
    records: withActionableIssues,
  });
}
