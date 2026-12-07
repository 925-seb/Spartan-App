import nodemailer from "nodemailer";

export interface Mail { to: string; subject: string; text: string; html: string }
export interface Mailer { send(mail: Mail): Promise<void> }

/** Development / test mailer: keeps messages in memory and logs the link to the console. */
export class MemoryMailer implements Mailer {
  sent: Mail[] = [];
  constructor(private log = false) {}
  async send(mail: Mail) {
    this.sent.push(mail);
    if (this.log) console.log(`\n[mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
  }
  last() { return this.sent[this.sent.length - 1]; }
}

/** Email Delivery Service (supporting actor, UC-3): any SMTP provider via SMTP_URL. */
export class SmtpMailer implements Mailer {
  private transport;
  constructor(url: string, private from: string) { this.transport = nodemailer.createTransport(url); }
  async send(mail: Mail) { await this.transport.sendMail({ from: this.from, ...mail }); }
}

export function verificationEmail(link: string): Omit<Mail, "to"> {
  return {
    subject: "Verify your SJSU email for Spartan App",
    text: `Welcome to Spartan App!\n\nVerify your SJSU email with this link (single use, expires in 24 hours):\n${link}\n\nIf you did not request this, ignore this email.`,
    html: `<p>Welcome to Spartan App!</p><p><a href="${link}">Verify your SJSU email</a></p><p>This link works once and expires in 24 hours. If you did not request it, ignore this email.</p>`,
  };
}
