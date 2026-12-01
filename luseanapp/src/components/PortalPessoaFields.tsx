"use client";

import type { CdpesInput } from "@/lib/pessoa";

export type PessoaFormState = {
  nome: string;
  cpf: string;
  dtnasc: string;
  pai: string;
  mae: string;
  endlogr: string;
  endnum: string;
  endcompl: string;
  endbai: string;
  endcid: string;
  enduf: string;
  email: string;
  celular: string;
  fone2: string;
  redsoc: string;
  sexo: string;
  escolar: string;
  ocupacao: string;
};

export const emptyPessoaForm = (): PessoaFormState => ({
  nome: "",
  cpf: "",
  dtnasc: "",
  pai: "",
  mae: "",
  endlogr: "",
  endnum: "",
  endcompl: "",
  endbai: "",
  endcid: "",
  enduf: "",
  email: "",
  celular: "",
  fone2: "",
  redsoc: "",
  sexo: "",
  escolar: "",
  ocupacao: "",
});

export function pessoaFormFromRecord(r: {
  nome?: string | null;
  cpf?: string | null;
  dtnasc?: string | null;
  pai?: string | null;
  mae?: string | null;
  endlogr?: string | null;
  endnum?: string | null;
  endcompl?: string | null;
  endbai?: string | null;
  endcid?: string | null;
  enduf?: string | null;
  email?: string | null;
  celular?: string | null;
  fone2?: string | null;
  redsoc?: unknown;
  sexo?: string | null;
  escolar?: number | null;
  ocupacao?: string | null;
}): PessoaFormState {
  return {
    nome: r.nome ?? "",
    cpf: r.cpf ?? "",
    dtnasc: r.dtnasc ? String(r.dtnasc).slice(0, 10) : "",
    pai: r.pai ?? "",
    mae: r.mae ?? "",
    endlogr: r.endlogr ?? "",
    endnum: r.endnum ?? "",
    endcompl: r.endcompl ?? "",
    endbai: r.endbai ?? "",
    endcid: r.endcid ?? "",
    enduf: r.enduf ?? "",
    email: r.email ?? "",
    celular: r.celular ?? "",
    fone2: r.fone2 ?? "",
    redsoc:
      r.redsoc == null
        ? ""
        : typeof r.redsoc === "string"
          ? r.redsoc
          : JSON.stringify(r.redsoc),
    sexo: r.sexo ?? "",
    escolar: r.escolar != null ? String(r.escolar) : "",
    ocupacao: r.ocupacao ?? "",
  };
}

export function pessoaFormToInput(f: PessoaFormState): CdpesInput {
  return {
    nome: f.nome,
    cpf: f.cpf,
    dtnasc: f.dtnasc || null,
    pai: f.pai,
    mae: f.mae,
    endlogr: f.endlogr,
    endnum: f.endnum,
    endcompl: f.endcompl,
    endbai: f.endbai,
    endcid: f.endcid,
    enduf: f.enduf,
    email: f.email,
    celular: f.celular,
    fone2: f.fone2,
    redsoc: f.redsoc || null,
    sexo: f.sexo || null,
    escolar: f.escolar || null,
    ocupacao: f.ocupacao,
  };
}

type Props = {
  value: PessoaFormState;
  onChange: (next: PessoaFormState) => void;
  escolarOptions: { id: number; escol: string }[];
  disabled?: boolean;
};

export function PortalPessoaFields({
  value,
  onChange,
  escolarOptions,
  disabled,
}: Props) {
  function set<K extends keyof PessoaFormState>(key: K, v: PessoaFormState[K]) {
    onChange({ ...value, [key]: v });
  }

  return (
    <div className="portal-form-grid">
      <label className="portal-login-field">
        <span>Nome</span>
        <input
          value={value.nome}
          onChange={(e) => set("nome", e.target.value)}
          maxLength={40}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>CPF</span>
        <input
          value={value.cpf}
          onChange={(e) => set("cpf", e.target.value)}
          inputMode="numeric"
          disabled={disabled}
          aria-describedby="cpf-hint"
        />
        <span id="cpf-hint" className="portal-field-hint">
          11 dígitos com dígito verificador válido
        </span>
      </label>
      <label className="portal-login-field">
        <span>Nascimento</span>
        <input
          type="date"
          value={value.dtnasc}
          onChange={(e) => set("dtnasc", e.target.value)}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Sexo</span>
        <select
          value={value.sexo}
          onChange={(e) => set("sexo", e.target.value)}
          disabled={disabled}
        >
          <option value="">—</option>
          <option value="M">M</option>
          <option value="F">F</option>
          <option value="O">O</option>
        </select>
      </label>
      <label className="portal-login-field">
        <span>Pai</span>
        <input
          value={value.pai}
          onChange={(e) => set("pai", e.target.value)}
          maxLength={40}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Mãe</span>
        <input
          value={value.mae}
          onChange={(e) => set("mae", e.target.value)}
          maxLength={40}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Logradouro</span>
        <input
          value={value.endlogr}
          onChange={(e) => set("endlogr", e.target.value)}
          maxLength={20}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Número</span>
        <input
          value={value.endnum}
          onChange={(e) => set("endnum", e.target.value)}
          maxLength={10}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Complemento</span>
        <input
          value={value.endcompl}
          onChange={(e) => set("endcompl", e.target.value)}
          maxLength={10}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Bairro</span>
        <input
          value={value.endbai}
          onChange={(e) => set("endbai", e.target.value)}
          maxLength={20}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Cidade</span>
        <input
          value={value.endcid}
          onChange={(e) => set("endcid", e.target.value)}
          maxLength={30}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>UF</span>
        <input
          value={value.enduf}
          onChange={(e) => set("enduf", e.target.value)}
          maxLength={2}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Celular</span>
        <input
          value={value.celular}
          onChange={(e) => set("celular", e.target.value)}
          maxLength={20}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Fone 2</span>
        <input
          value={value.fone2}
          onChange={(e) => set("fone2", e.target.value)}
          maxLength={20}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>E-mail</span>
        <input
          type="email"
          value={value.email}
          onChange={(e) => set("email", e.target.value)}
          maxLength={40}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field">
        <span>Ocupação</span>
        <input
          value={value.ocupacao}
          onChange={(e) => set("ocupacao", e.target.value)}
          maxLength={20}
          disabled={disabled}
        />
      </label>
      <label className="portal-login-field portal-span-2">
        <span>Escolaridade</span>
        <select
          value={value.escolar}
          onChange={(e) => set("escolar", e.target.value)}
          disabled={disabled}
        >
          <option value="">—</option>
          {escolarOptions.map((o) => (
            <option key={o.id} value={String(o.id)}>
              {o.escol}
            </option>
          ))}
        </select>
      </label>
      <label className="portal-login-field portal-span-2">
        <span>Rede social (JSON ou texto)</span>
        <input
          value={value.redsoc}
          onChange={(e) => set("redsoc", e.target.value)}
          disabled={disabled}
        />
      </label>
    </div>
  );
}
