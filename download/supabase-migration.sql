-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ANALYST', 'REVIEWER', 'COMMITTEE', 'POLICY_MANAGER', 'AUDITOR');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "commercialRegister" TEXT NOT NULL,
    "sector" TEXT NOT NULL DEFAULT 'عام',
    "stageMethod" TEXT NOT NULL DEFAULT 'آلي من النمو',
    "stageManual" TEXT,
    "goingConcernDoubt" TEXT NOT NULL DEFAULT 'لا',
    "defaultProbability" DOUBLE PRECISION,
    "topCustomer" DOUBLE PRECISION,
    "top3Customers" DOUBLE PRECISION,
    "topSupplier" DOUBLE PRECISION,
    "ltmRevenue" DOUBLE PRECISION,
    "ltmPrevRevenue" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'تمويل دين',
    "amount" DOUBLE PRECISION,
    "tenorMonths" INTEGER,
    "uses" TEXT NOT NULL DEFAULT '',
    "collateralType" TEXT NOT NULL DEFAULT '',
    "collateralValue" DOUBLE PRECISION,
    "financingInForecast" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'مسودة',
    "nogoFlags" TEXT NOT NULL DEFAULT '{}',
    "pendingManualChecks" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FinancialStatement" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'مدققة',
    "fields" TEXT NOT NULL,

    CONSTRAINT "FinancialStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionAnswer" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "questionId" INTEGER NOT NULL,
    "answer" TEXT,
    "applicable" BOOLEAN NOT NULL DEFAULT true,
    "verification" TEXT NOT NULL DEFAULT 'غير متحقق',
    "justification" TEXT,
    "documentName" TEXT,
    "verifiedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentState" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'مفقود',
    "note" TEXT,
    "receivedAt" TIMESTAMP(3),

    CONSTRAINT "DocumentState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgingReport" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "triggerReasons" TEXT NOT NULL DEFAULT '[]',
    "requested" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'لا يطلب',
    "reportRef" TEXT,
    "matchApproval" TEXT,
    "qualityResult" TEXT,
    "reviewer" TEXT,
    "closedAt" TIMESTAMP(3),
    "waiverReason" TEXT,

    CONSTRAINT "AgingReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GateCheck" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "result" TEXT NOT NULL DEFAULT 'معلق',
    "note" TEXT,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GateCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PolicyVersion" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'مقترح',
    "settingsJson" TEXT NOT NULL,
    "notes" TEXT,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PolicyVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SectorReference" (
    "id" TEXT NOT NULL,
    "sector" TEXT NOT NULL,
    "indicatorKey" TEXT NOT NULL,
    "sectorValue" DOUBLE PRECISION NOT NULL,
    "marketValue" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "SectorReference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScenarioTest" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "applicationId" TEXT,
    "policyVersionId" TEXT,
    "overrides" TEXT NOT NULL,
    "baseline" TEXT,
    "lastResult" TEXT,
    "regression" BOOLEAN,
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScenarioTest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" TEXT,
    "after" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Decision" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "policyVersionId" TEXT,
    "level" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "score" DOUBLE PRECISION,
    "scoreLabel" TEXT NOT NULL DEFAULT 'معتمدة',
    "reasonsJson" TEXT NOT NULL,
    "intermediatesJson" TEXT NOT NULL,
    "engineVersion" TEXT NOT NULL,
    "byId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Decision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" INTEGER NOT NULL,
    "section" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "care" INTEGER NOT NULL DEFAULT 0,
    "stop" INTEGER NOT NULL DEFAULT 0,
    "sectorRef" TEXT NOT NULL DEFAULT 'لا',
    "stageRef" TEXT NOT NULL DEFAULT 'لا',
    "volatility" TEXT NOT NULL DEFAULT 'لا ينطبق',
    "evidence" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionOption" (
    "id" SERIAL NOT NULL,
    "questionId" INTEGER NOT NULL,
    "grade" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "desc" TEXT,

    CONSTRAINT "QuestionOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StageCoeff" (
    "id" SERIAL NOT NULL,
    "questionId" INTEGER NOT NULL,
    "nascent" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "growth" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "mature" DOUBLE PRECISION NOT NULL DEFAULT 1,

    CONSTRAINT "StageCoeff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Indicator" (
    "id" INTEGER NOT NULL,
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "importance" BOOLEAN NOT NULL DEFAULT false,
    "sectorRef" BOOLEAN NOT NULL DEFAULT false,
    "stageRef" BOOLEAN NOT NULL DEFAULT false,
    "volatility" BOOLEAN NOT NULL DEFAULT false,
    "evidence" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Indicator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScoreTable" (
    "id" SERIAL NOT NULL,
    "scope" TEXT NOT NULL,
    "variant" TEXT NOT NULL,
    "rowIndex" INTEGER NOT NULL,
    "name" TEXT,
    "direction" INTEGER,
    "cutsJson" TEXT NOT NULL,

    CONSTRAINT "ScoreTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentDef" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "linksJson" TEXT NOT NULL,

    CONSTRAINT "DocumentDef_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Application_code_key" ON "Application"("code");

-- CreateIndex
CREATE UNIQUE INDEX "FinancialStatement_applicationId_kind_year_key" ON "FinancialStatement"("applicationId", "kind", "year");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionAnswer_applicationId_questionId_key" ON "QuestionAnswer"("applicationId", "questionId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentState_applicationId_name_key" ON "DocumentState"("applicationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "AgingReport_applicationId_kind_key" ON "AgingReport"("applicationId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "SectorReference_sector_indicatorKey_key" ON "SectorReference"("sector", "indicatorKey");

-- CreateIndex
CREATE INDEX "QuestionOption_questionId_idx" ON "QuestionOption"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "StageCoeff_questionId_key" ON "StageCoeff"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "ScoreTable_scope_variant_rowIndex_key" ON "ScoreTable"("scope", "variant", "rowIndex");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentDef_name_key" ON "DocumentDef"("name");

-- AddForeignKey
ALTER TABLE "Application" ADD CONSTRAINT "Application_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FinancialStatement" ADD CONSTRAINT "FinancialStatement_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionAnswer" ADD CONSTRAINT "QuestionAnswer_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentState" ADD CONSTRAINT "DocumentState_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgingReport" ADD CONSTRAINT "AgingReport_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GateCheck" ADD CONSTRAINT "GateCheck_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScenarioTest" ADD CONSTRAINT "ScenarioTest_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScenarioTest" ADD CONSTRAINT "ScenarioTest_policyVersionId_fkey" FOREIGN KEY ("policyVersionId") REFERENCES "PolicyVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_policyVersionId_fkey" FOREIGN KEY ("policyVersionId") REFERENCES "PolicyVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Decision" ADD CONSTRAINT "Decision_byId_fkey" FOREIGN KEY ("byId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionOption" ADD CONSTRAINT "QuestionOption_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StageCoeff" ADD CONSTRAINT "StageCoeff_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

