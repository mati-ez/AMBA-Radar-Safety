import type {JobApplication} from '../types';
import {daysSince} from './calculations';

export type MessageChannel = 'whatsapp' | 'email';
export type MessageTone = 'cordial' | 'directo';

export interface GeneratedMessage {
  subject: string;
  body: string;
}

export function generateFollowUpMessage(
  job: JobApplication,
  channel: MessageChannel,
  tone: MessageTone,
  senderName = ''
): GeneratedMessage {
  const days = daysSince(job.updatedAt);
  const nameLine = senderName.trim() ? senderName.trim() : '[Tu nombre]';
  const recipient = job.receivedBy?.trim()
    ? `Hola ${job.receivedBy.trim()}`
    : job.track === 'it_career'
      ? `Hola equipo de ${job.company}`
      : `Hola, ¿cómo están?`;

  const timeRef =
    days === 0
      ? 'hoy'
      : days === 1
        ? 'ayer'
        : `hace ${days} días`;

  if (job.status === 'hand_delivered') {
    const subject = `Seguimiento CV entregado - ${job.role}`;
    if (channel === 'whatsapp') {
      const body =
        tone === 'directo'
          ? `${recipient}, soy ${nameLine}. Dejé mi CV ${timeRef} en ${job.company}${job.address.streetAndNumber ? ` (${job.address.streetAndNumber})` : ''} para el puesto de ${job.role}. ¿Siguen buscando? Tengo disponibilidad inmediata. Gracias.`
          : `${recipient}, ¿cómo estás? Soy ${nameLine}. Quería hacer un breve seguimiento: ${timeRef} pasé a dejar mi CV en ${job.company} para el puesto de ${job.role}. Sigo muy interesado y disponible para una entrevista o prueba cuando les resulte cómodo. ¡Muchas gracias!`;
      return {subject, body};
    }

    const body = `${recipient},\n\nTe escribo brevemente para confirmar la recepción de mi CV, que entregué ${timeRef} en ${job.company}${job.address.localityOrDistrict ? ` (${job.address.localityOrDistrict})` : ''} para el puesto de ${job.role}.\n\n${
      tone === 'directo'
        ? 'Cuento con disponibilidad inmediata para empezar y me gustaría saber si el proceso sigue abierto.'
        : 'Me entusiasma mucho la posibilidad de sumarme al equipo y quedo a disposición para coordinar una charla o entrevista cuando les resulte conveniente.'
    }\n\nSaludos cordiales,\n${nameLine}`;
    return {subject, body};
  }

  if (job.status === 'interview' || job.status === 'trial') {
    const subject = `Confirmación y agradecimiento - ${job.role} en ${job.company}`;
    if (channel === 'whatsapp') {
      const body =
        tone === 'directo'
          ? `${recipient}, soy ${nameLine}. Quería confirmar mi disponibilidad para la instancia de ${job.status === 'trial' ? 'prueba' : 'entrevista'} del puesto de ${job.role}. ¿Me confirmás dirección exacta, piso/timbre y persona de contacto? ¡Gracias!`
          : `${recipient}, ¿cómo están? Soy ${nameLine}. Les escribo para agradecer la oportunidad y confirmar mi asistencia para el puesto de ${job.role}. Si me pueden reconfirmar el acceso o a quién debo anunciarme al llegar, se los agradezco mucho. ¡Nos vemos!`;
      return {subject, body};
    }

    const body = `${recipient},\n\nMuchas gracias por considerar mi perfil para el puesto de ${job.role} en ${job.company}.\n\nLes escribo para confirmar mi asistencia y consultar si necesitan que lleve alguna documentación impresa o información adicional. Si es presencial, agradecería reconfirmar piso, oficina o timbre para llegar con puntualidad.\n\nSaludos,\n${nameLine}`;
    return {subject, body};
  }

  if (job.track === 'it_career') {
    const subject = `Seguimiento postulación ${job.role} - ${nameLine}`;
    if (channel === 'whatsapp') {
      const body =
        tone === 'directo'
          ? `${recipient}, soy ${nameLine}. Me postulé ${timeRef} al rol de ${job.role}. ¿Tienen novedades del proceso o próximos pasos? Quedo atento. Gracias.`
          : `${recipient}, ¿cómo estás? Soy ${nameLine}. Hace unos días (${timeRef}) me postulé para ${job.role} y quería consultar cómo avanza la búsqueda. Si necesitan algún proyecto, repositorio o detalle extra de mi experiencia, con gusto lo comparto. ¡Gracias por tu tiempo!`;
      return {subject, body};
    }

    const body = `${recipient},\n\nEspero que estén muy bien. Les escribo para hacer seguimiento de mi postulación enviada ${timeRef} para la posición de ${job.role}.\n\n${
      tone === 'directo'
        ? 'Quería consultar si hay novedades sobre los próximos pasos del proceso de selección.'
        : 'Sigo muy interesado en el rol y en la posibilidad de aportar al equipo. Si necesitan muestras adicionales de código, portfolio o coordinar una llamada breve, quedo a total disposición.'
    }\n\nSaludos cordiales,\n${nameLine}`;
    return {subject, body};
  }

  // quick_cash default (sent / seen)
  const subject = `Consulta por postulación - ${job.role}`;
  if (channel === 'whatsapp') {
    const body =
      tone === 'directo'
        ? `${recipient}, soy ${nameLine}. Envié mi CV ${timeRef} para ${job.role} en ${job.company}. ¿Continúa vigente la búsqueda? Tengo disponibilidad para entrevista. ¡Gracias!`
        : `${recipient}, ¿cómo están? Soy ${nameLine}. Les escribo con respeto para consultar por mi postulación enviada ${timeRef} para ${job.role}. Cuento con disponibilidad inmediata y me queda cómodo acercarme a ${job.zone || job.address.localityOrDistrict || 'la zona'}. ¡Muchas gracias!`;
    return {subject, body};
  }

  const body = `${recipient},\n\nMe comunico brevemente para consultar el estado de mi postulación enviada ${timeRef} para cubrir el puesto de ${job.role} en ${job.company}.\n\nCuento con disponibilidad horaria y muchas ganas de trabajar. Quedo a disposición para una entrevista.\n\nSaludos cordiales,\n${nameLine}`;
  return {subject, body};
}
