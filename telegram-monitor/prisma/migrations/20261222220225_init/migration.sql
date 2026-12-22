-- CreateTable
CREATE TABLE "Chat" (
    "id" BIGINT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "archiving" BOOLEAN NOT NULL DEFAULT false,
    "enabledAt" DATETIME,
    "enabledBy" BIGINT
);

-- CreateTable
CREATE TABLE "Message" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "chatId" BIGINT NOT NULL,
    "messageId" INTEGER NOT NULL,
    "senderId" BIGINT NOT NULL,
    "senderName" TEXT NOT NULL,
    "username" TEXT,
    "sentAt" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "text" TEXT,
    "searchText" TEXT NOT NULL DEFAULT '',
    "fileId" TEXT,
    "fileUniqueId" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "filePath" TEXT,
    "fileStatus" TEXT,
    "editedAt" DATETIME,
    "deletedAt" DATETIME,
    "deleteMethod" TEXT,
    "deletedBy" BIGINT,
    "batchId" TEXT,
    CONSTRAINT "Message_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Revision" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "messageId" INTEGER NOT NULL,
    "text" TEXT,
    "savedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Revision_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Message_deletedAt_idx" ON "Message"("deletedAt");

-- CreateIndex
CREATE INDEX "Message_sentAt_idx" ON "Message"("sentAt");

-- CreateIndex
CREATE INDEX "Message_senderId_idx" ON "Message"("senderId");

-- CreateIndex
CREATE UNIQUE INDEX "Message_chatId_messageId_key" ON "Message"("chatId", "messageId");
