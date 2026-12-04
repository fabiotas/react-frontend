import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { whatsappService } from '../services/whatsappService';
import { agendaErrorMessage } from '../services/agendaService';

type Profile = Awaited<ReturnType<typeof whatsappService.profile>>;
type Challenge = Awaited<ReturnType<typeof whatsappService.challenge>>;

function displayTime(value: string) {
  return new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function WhatsAppProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void whatsappService.profile().then(result => {
      if (active) setProfile(result);
    }).catch(error => {
      if (active) setStatus(agendaErrorMessage(error, 'Não foi possível consultar o vínculo do WhatsApp.'));
    });
    return () => { active = false; };
  }, []);

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setStatus('');
    try {
      await action();
    } catch (error) {
      setStatus(agendaErrorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }

  function refresh() {
    return run(async () => {
      const result = await whatsappService.profile();
      setProfile(result);
      if (!result.pendingUntil) setChallenge(null);
      setStatus(result.phone ? 'Vínculo confirmado pelo servidor.' : 'Ainda não há um WhatsApp vinculado.');
    }, 'Não foi possível consultar o vínculo.');
  }

  function generate() {
    return run(async () => {
      const result = await whatsappService.challenge();
      setChallenge(result);
      setProfile(current => current && { ...current, pendingUntil: result.expiresAt });
    }, 'Não foi possível gerar o código.');
  }

  function revoke() {
    if (!window.confirm('Desvincular o WhatsApp e invalidar códigos e confirmações pendentes?')) return;
    return run(async () => {
      await whatsappService.revoke();
      setChallenge(null);
      setProfile(current => current && { ...current, phone: null, verifiedAt: null, pendingUntil: null });
      setStatus('Vínculo e códigos pendentes removidos.');
    }, 'Não foi possível confirmar a remoção do vínculo.');
  }

  const command = challenge ? 'VINCULAR ' + challenge.code : '';
  const assistantNumber = challenge?.assistantNumber || profile?.assistantNumber;
  const link = assistantNumber && command
    ? 'https://wa.me/' + assistantNumber.replace(/^\+/, '') + '?text=' + encodeURIComponent(command)
    : null;

  return (
    <section className="glass rounded-2xl p-6 space-y-4">
      <h2 className="flex items-center gap-2 font-semibold text-neutral-800">
        <MessageCircle className="h-5 w-5 text-primary-600" />
        WhatsApp da agenda
      </h2>
      {profile && (
        <p className="text-sm text-neutral-700">
          {profile.phone ? 'Número verificado: ' + profile.phone : 'Nenhum número vinculado.'}
        </p>
      )}
      {profile && !assistantNumber && (
        <p className="text-sm text-neutral-600">O número do assistente ainda está em preparação no piloto.</p>
      )}
      {challenge ? (
        <div className="rounded-lg border border-neutral-200 p-3 space-y-2">
          <p className="text-sm">Código de uso único válido até {displayTime(challenge.expiresAt)}.</p>
          <code className="block break-all select-all text-sm font-semibold">{command}</code>
          {link && (
            <a className="text-primary-700 underline" href={link} target="_blank" rel="noreferrer">
              Abrir WhatsApp para enviar o código
            </a>
          )}
        </div>
      ) : profile?.pendingUntil && (
        <p className="text-sm">Há um código pendente até {displayTime(profile.pendingUntil)}. Gere outro se precisar.</p>
      )}
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" onClick={generate} disabled={busy || !profile} className="rounded-lg bg-primary-700 px-3 py-2 text-white disabled:opacity-50">
          {profile?.phone ? 'Vincular outro número' : profile?.pendingUntil ? 'Gerar novo código' : 'Gerar código'}
        </button>
        <button type="button" onClick={refresh} disabled={busy} className="text-primary-700 underline disabled:opacity-50">
          Verificar vínculo
        </button>
        {(profile?.phone || profile?.pendingUntil) && (
          <button type="button" onClick={revoke} disabled={busy} className="text-red-700 underline disabled:opacity-50">
            {profile.phone ? 'Desvincular' : 'Cancelar código'}
          </button>
        )}
      </div>
      <p role="status" className="text-sm text-neutral-700">{status}</p>
    </section>
  );
}
