import "dotenv/config";
import { mailTransport } from "./mail.js";
let smtp;
try {
  smtp=mailTransport();
  await smtp.verify();
  console.log("Gmail/SMTP authentication succeeded. No email sent.");
} catch(error) {
  console.error(`Email verification failed: ${error.code || "CONFIGURATION"} ${error.responseCode || ""}`);
  if(error.code === "EAUTH") console.error("Check that SMTP_USER and the app password belong to the same account. Update SMTP_PASS directly in .env.");
  else console.error("Check SMTP settings and network access.");
  process.exitCode=1;
} finally {smtp?.close();}
