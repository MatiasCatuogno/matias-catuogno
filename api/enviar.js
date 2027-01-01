import Busboy from "busboy";
import nodemailer from "nodemailer";

const expresiones = {
 nombre: /^[a-zA-ZÀ-ÿ\s]{1,30}$/,
 asunto: /^[a-zA-ZÀ-ÿ\s]{1,20}$/,
 email: /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/,
 mensaje: /^[\s\S]{4,500}$/,
};

function escapeHtml(value) {
 return String(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#039;");
};

function leerJsonOUrlencoded(req) {
 if (!req.body || typeof req.body !== "object") return {};
 return req.body;
};

function leerMultipart(req) {
 return new Promise((resolve, reject) => {
  const fields = {};

  try {
   const busboy = Busboy({ headers: req.headers, limits: { files: 0, fields: 10 } });

   busboy.on("field", (name, value) => {
    if (Object.prototype.hasOwnProperty.call(expresiones, name)) {
     fields[name] = value;
    }
   });
   busboy.on("error", reject);
   busboy.on("finish", () => resolve(fields));
   req.pipe(busboy);
  } catch (error) {
   reject(error);
  };
 });
};

async function leerDatos(req) {
 const contentType = req.headers["content-type"] || "";

 if (contentType.includes("multipart/form-data")) {
  return leerMultipart(req);
 };

 return leerJsonOUrlencoded(req);
};

export default async function handler(req, res) {
 if (req.method !== "POST") {
  res.setHeader("Allow", "POST");
  return res.status(405).json({ status: "error", message: "Método no permitido" });
 };

 try {
  const datos = await leerDatos(req);
  const nombre = String(datos.nombre || "").trim();
  const email = String(datos.email || "").trim();
  const asunto = String(datos.asunto || "").trim();
  const mensaje = String(datos.mensaje || "").trim();

  if (!expresiones.nombre.test(nombre)) {
   return res.status(400).json({ status: "error", message: "El nombre debe tener entre 1 y 30 caracteres" });
  };
  if (!expresiones.email.test(email)) {
   return res.status(400).json({ status: "error", message: "El correo electrónico no es válido" });
  };
  if (!expresiones.asunto.test(asunto)) {
   return res.status(400).json({ status: "error", message: "El asunto debe tener entre 1 y 20 caracteres" });
  };
  if (!expresiones.mensaje.test(mensaje)) {
   return res.status(400).json({ status: "error", message: "El mensaje debe tener entre 4 y 500 caracteres" });
  };

  const gmailUser = process.env.GMAIL_USER;
  const gmailPassword = process.env.GMAIL_APP_PASSWORD;

  if (!gmailUser || !gmailPassword) {
   console.error("Faltan las variables GMAIL_USER y GMAIL_APP_PASSWORD");
   return res.status(500).json({ status: "error", message: "El servicio de correo no está configurado" });
  };

  const transporter = nodemailer.createTransport({
   service: "gmail",
   auth: {
    user: gmailUser,
    pass: gmailPassword,
   },
  });

  const fromEmail = process.env.FROM_EMAIL || gmailUser;
  const fromName = process.env.FROM_NAME || "Formulario de contacto";
  const toEmail = process.env.TO_EMAIL || gmailUser;
  const toName = process.env.TO_NAME || "";

  await transporter.sendMail({
   from: `"${fromName}" <${fromEmail}>`,
   to: toName ? `"${toName}" <${toEmail}>` : toEmail,
   replyTo: `"${nombre}" <${email}>`,
   subject: "Formulario - Correo de contacto",
   text: `Nuevo mensaje recibido:\n\nNombre: ${nombre}\nAsunto: ${asunto}\nEmail: ${email}\nMensaje: ${mensaje}`,
   html: `
    <h2>Nuevo mensaje recibido:</h2>
    <p><strong>Nombre:</strong> ${escapeHtml(nombre)}</p>
    <p><strong>Asunto:</strong> ${escapeHtml(asunto)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Mensaje:</strong> ${escapeHtml(mensaje).replace(/\n/g, "<br>")}</p>
   `,
  });

  return res.status(200).json({ status: "success", message: "Correo enviado correctamente" });
 } catch (error) {
  console.error("Error enviando el correo:", error);
  return res.status(500).json({ status: "error", message: "Error al enviar el correo" });
 };
};