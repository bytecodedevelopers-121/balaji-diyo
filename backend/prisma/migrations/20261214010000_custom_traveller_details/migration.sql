-- AlterTable
ALTER TABLE "custom_travellers" ADD COLUMN "passportExpiry" TIMESTAMP(3),
ADD COLUMN "idType" VARCHAR(20),
ADD COLUMN "emergencyContact" VARCHAR(200),
ADD COLUMN "dietary" VARCHAR(60);
