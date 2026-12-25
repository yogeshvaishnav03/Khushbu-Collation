import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nodemailer from "nodemailer";
import { config } from "../config";
import { background, bus, rupees, type FullOrder } from "../lib";

const transport = config.smtp
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    })
  : null;

/** Without SMTP settings, emails are saved to .data/outbox so you can read what would have been sent. */
async function send(to: string, subject: string, text: string) {
  if (!to) return;
  if (transport) {
    await transport.sendMail({ from: `${config.storeName} <${config.mailFrom}>`, to, subject, text });
    return;
  }
  if (config.hosted) return console.warn("An email was not sent, because SMTP is not set up.");
  await mkdir(config.outboxDir, { recursive: true });
  const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${subject.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}.txt`;
  await writeFile(path.join(config.outboxDir, name), `To: ${to}\nSubject: ${subject}\n\n${text}\n`, "utf8");
}

const METAL = { YELLOW_GOLD: "Yellow gold tone", ROSE_GOLD: "Rose gold tone", SILVER: "Silver tone" };
const itemLines = (o: FullOrder) => o.items.map((i) => `- ${i.name}, ${METAL[i.metal]} (${i.sku}) x ${i.quantity}: ${rupees(i.price * i.quantity)}`).join("\n");
const orderLink = (o: FullOrder) => `${config.publicUrl}/order/${o.number}?t=${o.accessToken}`;

export async function sendNewOrderAlert(order: FullOrder) {
  try {
    await send(
      config.adminAlertEmail,
      `New order ${order.number}, ${rupees(order.total)}`,
      `Order: ${order.number}\nCustomer: ${order.name}\n\n${itemLines(order)}\n\nTotal: ${rupees(order.total)}\nGift box: ${order.giftBox ? "yes" : "no"}\n\nOpen it: ${config.publicUrl}/admin/orders?q=${order.number}`,
    );
  } catch (error) {
    console.error("Admin order alert failed", error); // An email problem must never affect the order.
  }
}

async function tellCustomer(order: FullOrder, subject: string, message: string) {
  try {
    await send(order.email, subject, `Hello ${order.name},\n\n${message}\n\n${itemLines(order)}\n\nTotal: ${rupees(order.total)}\n\nSee your order: ${orderLink(order)}\n\n${config.storeName}`);
  } catch (error) {
    console.error("Customer email failed", error);
  }
}

bus.on("order.created", (order) => {
  background(sendNewOrderAlert(order));
  background(tellCustomer(order, `Order ${order.number} confirmed`, "Thank you. We have your payment and are preparing your order."));
});
bus.on("order.updated", (order) => {
  if (order.isSample) return;
  if (order.status === "SHIPPED") background(tellCustomer(order, `Order ${order.number} is on its way`, `Your order was shipped with ${order.courier}. Tracking number: ${order.tracking}`));
  if (order.status === "DELIVERED") background(tellCustomer(order, `Order ${order.number} was delivered`, "Your order has been delivered. We hope you love it."));
  if (order.status === "CANCELLED") background(tellCustomer(order, `Order ${order.number} was cancelled`, order.paymentStatus === "REFUND_DUE" ? "Your order was cancelled and your refund will be arranged." : "Your order was cancelled. You were not charged."));
});
