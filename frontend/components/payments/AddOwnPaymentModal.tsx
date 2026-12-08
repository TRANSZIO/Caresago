'use client';

import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { User as UserIcon, X } from 'lucide-react';
import { paymentService } from '../../services/payment.service';
import { PaymentConfigItem } from '../../types/payment';

type GatewayProvider = 'PhonePe' | 'Razorpay' | 'Cashfree' | 'Paytm';

interface AddOwnPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (createdConfig: PaymentConfigItem) => void;
  currentUser?: {
    fullName?: string;
    username?: string;
    employeeId?: string;
  } | null;
}

/**
 * Shared modal for adding payment gateway credentials strictly for the logged-in user
 * and assigning the created configuration directly inside Machine Create / Edit screens.
 */
export function AddOwnPaymentModal({
  isOpen,
  onClose,
  onCreated,
  currentUser,
}: AddOwnPaymentModalProps) {
  const [gatewayProvider, setGatewayProvider] = useState<GatewayProvider>('PhonePe');
  const [gatewayEnvironment, setGatewayEnvironment] = useState<'SANDBOX' | 'PRODUCTION'>('SANDBOX');
  const [merchantId, setMerchantId] = useState('');
  const [providerId, setProviderId] = useState('');
  const [storeId, setStoreId] = useState('');
  const [terminalId, setTerminalId] = useState('');
  const [saltKey, setSaltKey] = useState('');
  const [saltIndex, setSaltIndex] = useState('1');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [paymentModalError, setPaymentModalError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setGatewayProvider('PhonePe');
    setGatewayEnvironment('SANDBOX');
    setMerchantId('');
    setProviderId('');
    setStoreId('');
    setTerminalId('');
    setSaltKey('');
    setSaltIndex('1');
    setApiKey('');
    setApiSecret('');
    setClientId('');
    setClientSecret('');
    setPaymentModalError('');
  }, [isOpen]);

  const createOwnPaymentMutation = useMutation({
    mutationFn: (payload: {
      provider: string;
      merchant_id: string;
      store_id?: string;
      terminal_id?: string;
      provider_id?: string;
      client_id?: string;
      client_secret?: string;
      api_key?: string;
      api_secret?: string;
      salt_key?: string;
      salt_index?: string;
      environment?: string;
    }) => paymentService.createPaymentConfig(payload),
    onSuccess: (createdConfig: PaymentConfigItem) => {
      onCreated(createdConfig);
      onClose();
    },
    onError: (err: any) => {
      setPaymentModalError(err?.response?.data?.message || 'Failed to add payment details.');
    },
  });

  const handleSaveOwnPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentModalError('');

    if (!merchantId.trim()) {
      setPaymentModalError('Merchant ID (MID) is required.');
      return;
    }

    createOwnPaymentMutation.mutate({
      provider: gatewayProvider,
      environment: gatewayEnvironment,
      merchant_id: merchantId.trim(),
      provider_id: providerId.trim() || undefined,
      store_id: storeId.trim() || undefined,
      terminal_id: terminalId.trim() || undefined,
      ...(gatewayProvider === 'PhonePe'
        ? {
            salt_key: saltKey.trim() || undefined,
            salt_index: saltIndex.trim() || '1',
          }
        : gatewayProvider === 'Razorpay'
          ? {
              api_key: apiKey.trim() || undefined,
              api_secret: apiSecret.trim() || undefined,
            }
          : {
              client_id: clientId.trim() || undefined,
              client_secret: clientSecret.trim() || undefined,
            }),
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#0c121e]">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Add My Payment Details
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Saved to your account only and automatically assigned to this machine.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 px-3 py-2 rounded-xl bg-teal-500/10 border border-teal-500/20 text-[11px] font-semibold text-teal-800 dark:text-teal-300 flex items-center gap-2">
          <UserIcon className="h-3.5 w-3.5 text-teal-600 shrink-0" />
          <span>
            Owner: {currentUser?.fullName || currentUser?.username}
            {currentUser?.employeeId ? ` (${currentUser.employeeId})` : ''}
          </span>
        </div>

        {paymentModalError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {paymentModalError}
          </div>
        )}

        <form onSubmit={handleSaveOwnPayment} className="mt-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Provider
              </label>
              <select
                value={gatewayProvider}
                onChange={(e) => setGatewayProvider(e.target.value as GatewayProvider)}
                className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="PhonePe">PhonePe</option>
                <option value="Razorpay">Razorpay</option>
                <option value="Cashfree">Cashfree</option>
                <option value="Paytm">Paytm</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Environment
              </label>
              <select
                value={gatewayEnvironment}
                onChange={(e) => setGatewayEnvironment(e.target.value as 'SANDBOX' | 'PRODUCTION')}
                className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="SANDBOX">SANDBOX</option>
                <option value="PRODUCTION">PRODUCTION</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Merchant ID (MID) *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. MERCH_123456"
              value={merchantId}
              onChange={(e) => setMerchantId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Provider ID
              </label>
              <input
                type="text"
                placeholder="e.g. TRANSZIOPID"
                value={providerId}
                onChange={(e) => setProviderId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Store ID
              </label>
              <input
                type="text"
                placeholder="STORE_001"
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Terminal ID (Optional)
              </label>
              <input
                type="text"
                placeholder="TERM_001"
                value={terminalId}
                onChange={(e) => setTerminalId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          {gatewayProvider === 'PhonePe' && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Salt Key
                </label>
                <input
                  type="password"
                  placeholder="Salt Key"
                  value={saltKey}
                  onChange={(e) => setSaltKey(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Salt Index
                </label>
                <input
                  type="text"
                  placeholder="1"
                  value={saltIndex}
                  onChange={(e) => setSaltIndex(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          )}

          {gatewayProvider === 'Razorpay' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  API Key
                </label>
                <input
                  type="text"
                  placeholder="rzp_test_..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  API Secret
                </label>
                <input
                  type="password"
                  placeholder="Secret"
                  value={apiSecret}
                  onChange={(e) => setApiSecret(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          )}

          {(gatewayProvider === 'Cashfree' || gatewayProvider === 'Paytm') && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Client ID
                </label>
                <input
                  type="text"
                  placeholder="Client ID"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Client Secret
                </label>
                <input
                  type="password"
                  placeholder="Secret"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createOwnPaymentMutation.isPending}
              className="rounded-xl bg-teal-600 px-4 py-2 font-bold text-white hover:bg-teal-500 disabled:opacity-50 cursor-pointer"
            >
              {createOwnPaymentMutation.isPending ? 'Saving...' : 'Save & Assign'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
