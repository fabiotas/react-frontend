import { Link } from 'react-router-dom';
import { currentTermsVersion } from '../utils/legalTerms';

const operator = import.meta.env.VITE_LEGAL_OPERATOR?.trim();
const operatorDetails = import.meta.env.VITE_LEGAL_OPERATOR_DETAILS?.trim();
const privacyEmail = import.meta.env.VITE_PRIVACY_EMAIL?.trim();

export default function Legal({ privacy = false }: { privacy?: boolean }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <nav className="flex flex-wrap gap-4 text-sm font-medium text-primary-800" aria-label="Links legais">
        <Link to="/">ÁreaHub</Link>
        <Link to="/termos">Termos de Uso</Link>
        <Link to="/privacidade">Política de Privacidade</Link>
      </nav>
      <article className="mt-6 space-y-5 rounded-2xl bg-white p-5 text-neutral-800 sm:p-8">
        <h1 className="text-3xl font-bold">{privacy ? 'Política de Privacidade' : 'Termos de Uso'}</h1>
        <p className="text-sm text-neutral-600">Versão {currentTermsVersion}</p>
        {operator && privacyEmail ? (
          <address className="not-italic">
            <p>{operator}</p>
            {operatorDetails && <p>{operatorDetails}</p>}
            <a className="text-primary-800 underline" href={`mailto:${privacyEmail}`}>{privacyEmail}</a>
          </address>
        ) : (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
            Minuta para revisão. A identificação do operador e o canal de contato serão preenchidos antes da publicação.
          </p>
        )}
        {privacy ? (
          <>
            <section>
              <h2 className="font-bold">Dados usados pelo ÁreaHub</h2>
              <p>Usamos nome, e-mail, credenciais protegidas e registro de aceite para operar a conta, autenticar acessos e comprovar os termos aplicáveis. Dados de anúncios, fotos, endereço e, quando escolhidos pelo anunciante, WhatsApp e coordenadas da área ficam disponíveis no catálogo público.</p>
            </section>
            <section>
              <h2 className="font-bold">Localização do visitante</h2>
              <p>Se você escolher “Ver áreas perto de mim” e autorizar no navegador, sua posição será usada no próprio navegador para comparar a distância até as áreas cadastradas. O ÁreaHub não envia sua posição ao servidor nem a guarda no perfil. Para voltar ao catálogo, selecione “Remover localização”. Você também pode revogar a permissão nas configurações do navegador.</p>
            </section>
            <section>
              <h2 className="font-bold">Agenda, WhatsApp e fornecedores</h2>
              <p>Os proprietários podem registrar visitas, locações e contatos no painel e, quando habilitado, pelo assistente no WhatsApp. Esses dados ficam restritos às pessoas autorizadas. Use somente os dados necessários para organizar o compromisso e informe o cliente sobre o registro quando aplicável.</p>
              <p className="mt-2">Usamos serviços de hospedagem e e-mail para operar o site. O assistente usa WhatsApp e serviços de IA da OpenAI para interpretar pedidos e transcrever áudio. Áudios enviados ao assistente, inclusive dados ditados, são encaminhados ao serviço de transcrição. Alguns fornecedores podem tratar dados fora do Brasil. Ao abrir uma conversa no WhatsApp, aplicam-se também os termos e a política desse serviço.</p>
            </section>
            <section>
              <h2 className="font-bold">Finalidades, retenção e seus direitos</h2>
              <p>Tratamos dados conforme a finalidade e a base legal aplicável, incluindo a operação dos serviços solicitados, obrigações legais e segurança. Mantemos os dados pelo tempo necessário a essas finalidades, observados os prazos legais e a defesa de direitos. Cookies de sessão mantêm o acesso autenticado.</p>
              <p className="mt-2">Você pode pedir confirmação do tratamento, acesso, correção, eliminação ou bloqueio quando cabíveis, portabilidade, informações sobre compartilhamentos e revogação de consentimento pelo canal de contato indicado nesta página. Você também pode apresentar petição à ANPD.</p>
            </section>
          </>
        ) : (
          <>
            <section>
              <h2 className="font-bold">Como funciona o ÁreaHub</h2>
              <p>O catálogo permite encontrar espaços, consultar a disponibilidade registrada e entrar em contato com o anunciante. Interessado e proprietário combinam preço final, pagamento, condições de uso, cancelamento, visita e locação diretamente. A consulta ao calendário não formaliza uma contratação.</p>
            </section>
            <section>
              <h2 className="font-bold">Cadastro e anúncios</h2>
              <p>Forneça informações verdadeiras, mantenha o acesso à conta seguro e publique apenas espaços, fotos e contatos que você tem autorização para divulgar. O proprietário é responsável pela atualização do anúncio, da agenda e das condições informadas, assim como pela regularidade do espaço e pelas obrigações aplicáveis à oferta.</p>
            </section>
            <section>
              <h2 className="font-bold">Agenda e dados de clientes</h2>
              <p>Registre somente dados necessários para administrar visitas e locações. Confira as datas, os dados do visitante e o resultado antes de repassar uma confirmação ao cliente. Ao usar o assistente, evite enviar documentos, dados financeiros ou outras informações desnecessárias pelo WhatsApp.</p>
            </section>
            <section>
              <h2 className="font-bold">Uso adequado e direitos</h2>
              <p>É proibido usar o serviço para fraude, publicidade enganosa, assédio ou divulgação indevida de dados. Anúncios ou acessos podem ser suspensos diante de abuso ou irregularidades, com informação sobre o motivo e canal de contestação quando cabível. Estes termos preservam os direitos previstos na legislação aplicável, inclusive os direitos do consumidor.</p>
            </section>
          </>
        )}
      </article>
    </main>
  );
}
