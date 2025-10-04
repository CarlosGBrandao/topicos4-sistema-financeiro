/*
  Warnings:

  - You are about to drop the column `ceoPercentage` on the `Loan` table. All the data in the column will be lost.
  - You are about to drop the column `igorShare` on the `Loan` table. All the data in the column will be lost.
  - You are about to drop the column `responsibleId` on the `Loan` table. All the data in the column will be lost.
  - You are about to drop the column `rickShare` on the `Loan` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[name]` on the table `Partner` will be added. If there are existing duplicate values, this will fail.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Loan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "orgao" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paymentDate" DATETIME NOT NULL,
    "principal" DECIMAL NOT NULL,
    "interestPercent" DECIMAL NOT NULL,
    "status" TEXT NOT NULL,
    "totalWithInterest" DECIMAL NOT NULL,
    "interestAmount" DECIMAL NOT NULL DEFAULT 0,
    "ceoShareType" TEXT NOT NULL DEFAULT 'PERCENT',
    "ceoShareValue" DECIMAL NOT NULL DEFAULT 0,
    "ceoSharePercent" DECIMAL NOT NULL DEFAULT 0,
    "ceoShareAmount" DECIMAL NOT NULL DEFAULT 0,
    "overdue" BOOLEAN NOT NULL,
    "creditorDisplayName" TEXT,
    "observations" TEXT,
    "responsibleReceiverId" TEXT,
    "canceled" BOOLEAN NOT NULL DEFAULT false,
    "canceledAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Loan_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Loan_responsibleReceiverId_fkey" FOREIGN KEY ("responsibleReceiverId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Loan" ("clientId", "createdAt", "creditorDisplayName", "id", "interestAmount", "interestPercent", "observations", "orgao", "overdue", "paymentDate", "principal", "status", "totalWithInterest", "updatedAt") SELECT "clientId", "createdAt", "creditorDisplayName", "id", "interestAmount", "interestPercent", "observations", "orgao", "overdue", "paymentDate", "principal", "status", "totalWithInterest", "updatedAt" FROM "Loan";
DROP TABLE "Loan";
ALTER TABLE "new_Loan" RENAME TO "Loan";
CREATE INDEX "Loan_status_idx" ON "Loan"("status");
CREATE INDEX "Loan_paymentDate_idx" ON "Loan"("paymentDate");
CREATE INDEX "Loan_canceled_idx" ON "Loan"("canceled");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Partner_name_key" ON "Partner"("name");
