"use client";

import { formatCep, formatCnpj } from "@/lib/br-format";
import type { CdempInput } from "@/lib/empresa";

export type EmpresaFormState = {
  razao_social: string;
  nome_fantasia: string;
  cnpj: string;
  segmento: string;
  contato_principal: string;
  telefone: string;
  email: string;
  end_logradouro: string;
  end_numero: string;
  end_complemento: string;
  end_bairro: string;
  end_cidade: string;
  end_uf: string;
  end_cep: string;
  site: string;
  inscricao_estadual: string;
  inscricao_municipal: string;
  observacoes: string;
};

export const emptyEmpresaForm = (): EmpresaFormState => ({
  razao_social: "",
  nome_fantasia: "",
  cnpj: "",
  segmento: "",
  contato_principal: "",
  telefone: "",
  email: "",
  end_logradouro: "",
  end_numero: "",
  end_complemento: "",
  end_bairro: "",
  end_cidade: "",
  end_uf: "",
  end_cep: "",
  site: "",
  inscricao_estadual: "",
  inscricao_municipal: "",
  observacoes: "",
});

export function empresaFormFromRecord(
  r: Partial<Record<keyof EmpresaFormState, string | null | undefined>>,
): EmpresaFormState {
  const e = emptyEmpresaForm();
  for (const key of Object.keys(e) as (keyof EmpresaFormState)[]) {
    const v = r[key];
    e[key] = v == null ? "" : String(v);
  }
  if (e.cnpj) e.cnpj = formatCnpj(e.cnpj);
  if (e.end_cep) e.end_cep = formatCep(e.end_cep);
  return e;
}

export function empresaFormToInput(f: EmpresaFormState): CdempInput {
  return { ...f };
}

type Props = {
  value: EmpresaFormState;
  /** Prefer React setState so updates can be functional (avoids lost fields on autofill/batch). */
  onChange: (
    next: EmpresaFormState | ((prev: EmpresaFormState) => EmpresaFormState),
  ) => void;
  disabled?: boolean;
  cnpjReadOnly?: boolean;
};

export function PortalEmpresaFields({
  value,
  onChange,
  disabled,
  cnpjReadOnly,
}: Props) {
  function set<K extends keyof EmpresaFormState>(key: K, v: EmpresaFormState[K]) {
    onChange((prev) => ({ ...prev, [key]: v }));
  }

  return (
    <div className="portal-form-grid">
      <label className="portal-login-field portal-span-2">
        <span>Nome fantasia</span>
        <input
          value={value.nome_fantasia}
          onChange={(e) => set("nome_fantasia", e.target.value)}
          maxLength={200}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field portal-span-2">
        <span>Razão social *</span>
        <input
          required
          value={value.razao_social}
          onChange={(e) => set("razao_social", e.target.value)}
          maxLength={200}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>CNPJ *</span>
        <input
          required
          value={value.cnpj}
          onChange={(e) => set("cnpj", formatCnpj(e.target.value))}
          inputMode="numeric"
          disabled={disabled || cnpjReadOnly}
          aria-describedby="cnpj-hint"
        />
        <span id="cnpj-hint" className="portal-field-hint">
          14 dígitos com dígito verificador válido
        </span>
      </label>
      <label className="portal-login-field">
        <span>Segmento</span>
        <input
          value={value.segmento}
          onChange={(e) => set("segmento", e.target.value)}
          maxLength={120}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Contato principal</span>
        <input
          value={value.contato_principal}
          onChange={(e) => set("contato_principal", e.target.value)}
          maxLength={150}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Telefone</span>
        <input
          value={value.telefone}
          onChange={(e) => set("telefone", e.target.value)}
          maxLength={30}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>E-mail</span>
        <input
          type="email"
          value={value.email}
          onChange={(e) => set("email", e.target.value)}
          maxLength={200}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field portal-span-2">
        <span>Logradouro</span>
        <input
          value={value.end_logradouro}
          onChange={(e) => set("end_logradouro", e.target.value)}
          maxLength={200}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Número</span>
        <input
          value={value.end_numero}
          onChange={(e) => set("end_numero", e.target.value)}
          maxLength={20}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Complemento</span>
        <input
          value={value.end_complemento}
          onChange={(e) => set("end_complemento", e.target.value)}
          maxLength={100}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Bairro</span>
        <input
          value={value.end_bairro}
          onChange={(e) => set("end_bairro", e.target.value)}
          maxLength={120}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Cidade</span>
        <input
          value={value.end_cidade}
          onChange={(e) => set("end_cidade", e.target.value)}
          maxLength={120}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>UF</span>
        <input
          value={value.end_uf}
          onChange={(e) => set("end_uf", e.target.value)}
          maxLength={2}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>CEP</span>
        <input
          value={value.end_cep}
          onChange={(e) => set("end_cep", formatCep(e.target.value))}
          inputMode="numeric"
          maxLength={9}
          disabled={disabled}
          aria-describedby="empresa-cep-hint"
        />
        <span id="empresa-cep-hint" className="portal-field-hint">
          00000-000
        </span>
      </label>
      <label className="portal-login-field">
        <span>Site</span>
        <input
          value={value.site}
          onChange={(e) => set("site", e.target.value)}
          maxLength={300}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>IE</span>
        <input
          value={value.inscricao_estadual}
          onChange={(e) => set("inscricao_estadual", e.target.value)}
          maxLength={30}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>IM</span>
        <input
          value={value.inscricao_municipal}
          onChange={(e) => set("inscricao_municipal", e.target.value)}
          maxLength={30}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field portal-span-2">
        <span>Observações</span>
        <input
          value={value.observacoes}
          onChange={(e) => set("observacoes", e.target.value)}
          disabled={disabled}
        />
      </label>
    </div>
  );
}
