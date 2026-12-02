import api from './api';

interface WhatsAppProfile {
  phone: string | null;
  verifiedAt: string | null;
  pendingUntil: string | null;
  assistantNumber: string | null;
}

interface WhatsAppChallenge {
  code: string;
  expiresAt: string;
  assistantNumber: string | null;
}

export const whatsappService = {
  async profile(): Promise<WhatsAppProfile> {
    const response = await api.get<{ data: WhatsAppProfile }>('/auth/me/whatsapp');
    return response.data.data;
  },

  async challenge(): Promise<WhatsAppChallenge> {
    const response = await api.post<{ data: WhatsAppChallenge }>('/auth/me/whatsapp/challenge');
    return response.data.data;
  },

  async revoke() {
    await api.delete('/auth/me/whatsapp');
  },
};
