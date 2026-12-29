# APRFlow

Análise Preliminar de Riscos (APR) e Permissão de Trabalho (PT) digital.
Site estático no GitHub Pages, banco no Supabase. Marca da JL Consultoria LTDA.

## Estrutura

```
aprflow/
├── index.html            Entrar (login)
├── app.html              Lista de documentos e editor da APR / PT
├── admin.html            Usuários, clientes e troca de senha
├── cat.html              Painel CAT: solicitações do formulário cat.aprflow.com.br (só administrador)
├── orcamento.html        Orçamento em PDF: nada é gravado, só o catálogo de produtos (só administrador)
├── verificar.html        Página pública aberta pelo QR code do documento
├── CNAME                 Domínio aprflow.com.br
├── assets/
│   ├── css/app.css       Visual do sistema
│   ├── css/orcamento.css Visual da página de Orçamento
│   ├── img/icone.svg     Ícone da aba do navegador
│   └── js/
│       ├── config.js     URL e chave pública do Supabase  ← preencher
│       ├── api.js        Conexão com o banco (funções RPC)
│       ├── menu.js       Menu lateral / inferior e sinais de situação
│       ├── editor.js     Abas, regras, assinaturas e documento
│       ├── pdf.js        PDF do documento (texto, cabeçalho, rodapé, marca d'água)
│       ├── assinatura.js Recorte das assinaturas
│       ├── app.js        Lista e navegação
│       ├── cat.js        Painel CAT
│       ├── orcamento.js  Página de Orçamento
│       ├── orcamento-pdf.js  PDF do orçamento
│       └── admin.js      Administração
├── sql/
│   ├── 01_estrutura.sql  Tabelas (rodar uma vez)
│   ├── 02_funcoes.sql    Funções e regras (rodar de novo a cada atualização)
│   ├── 03_primeiro_acesso.sql  Cria o administrador inicial (uma vez)
│   ├── 04_cat.sql        Formulário de CAT: tabelas, bucket e funções (rodar de novo a cada atualização)
│   ├── 05_orcamento.sql  Orçamento: tabelas e funções (rodar de novo a cada atualização, depois do 02)
│   └── 06_lista_documentos.sql  Detalhes e contagem da lista (já incluído no 02; serve para atualizar só isso)
├── supabase/functions/cat/index.ts  Função de servidor do formulário de CAT (colar no Supabase)
└── .github/workflows/
    ├── manter-ativo.yml  Ping diário para o Supabase gratuito não pausar
    └── backup.yml        Backup semanal criptografado
```

## Como funciona a segurança

- As tabelas ficam fechadas: RLS ligado e nenhuma política. O site não lê nem grava tabelas diretamente.
- Todo acesso passa por funções no banco, que conferem a sessão, o perfil e a empresa do usuário.
- As regras de liberação e encerramento também são conferidas no servidor.
- A chave `anon` em `config.js` é pública por natureza. A chave `service_role` nunca vai para o site.
- Documentos vão para a lixeira por 30 dias antes de serem apagados de vez (rascunho e cancelado: gestor ou administrador; encerrado: só o administrador, digitando o número). PT liberada ou suspensa não pode ser apagada. A limpeza da lixeira roda junto com o ping diário.

## Perfis

| Perfil | Pode fazer |
| --- | --- |
| Administrador da plataforma | Tudo, em todas as empresas; cadastra clientes |
| Gestor | Tudo na própria empresa; cadastra usuários |
| Técnico / Elaborador | Cria e preenche APR, encerra PT |
| Liberador | Preenche a aba de liberação, libera, suspende, retoma e encerra PT |
| Consulta | Só visualiza |

## Publicação, passo a passo

### 1. Supabase

1. Crie um projeto novo em supabase.com (região São Paulo).
2. Em **SQL Editor**, rode nesta ordem: `sql/01_estrutura.sql`, `sql/02_funcoes.sql`.
3. Edite `sql/03_primeiro_acesso.sql` com seu e-mail, senha e nome, e rode.
4. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public** para `assets/js/config.js`.

### 2. GitHub

1. Crie o repositório `aprflow` e envie todos os arquivos desta pasta.
   No plano gratuito do GitHub, o Pages exige repositório público. Isso não expõe dados: eles ficam no Supabase.
2. Em **Settings → Pages**: Source = *Deploy from a branch*, branch `main`, pasta `/ (root)`.
3. Em **Custom domain**, informe `aprflow.com.br` e depois marque **Enforce HTTPS**.

### 3. Domínio (Registro.br)

Na zona DNS de `aprflow.com.br`:

| Tipo | Nome | Valor |
| --- | --- | --- |
| A | (vazio) | 185.199.108.153 |
| A | (vazio) | 185.199.109.153 |
| A | (vazio) | 185.199.110.153 |
| A | (vazio) | 185.199.111.153 |
| CNAME | www | SEU-USUARIO.github.io |

### 4. Rotinas automáticas

Em **Settings → Secrets and variables → Actions**, cadastre:

| Segredo | Valor |
| --- | --- |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | Chave anon public |
| `SUPABASE_DB_URL` | Supabase → Connect → *Session pooler* (com a senha do banco) |
| `BACKUP_SENHA` | Uma senha forte só para os backups. Guarde fora do GitHub |

O GitHub desativa rotinas agendadas em repositórios sem alterações por 60 dias. Se isso acontecer, reative em **Actions**.

### 5. Primeiro uso

1. Entre em `aprflow.com.br` com o administrador criado no passo 1.
2. Em **Administração → Clientes**, cadastre a empresa atendida.
3. Em **Administração → Usuários**, crie os gestores, técnicos e liberadores.

## Restaurar um backup

1. Baixe o arquivo em **Actions → Backup do banco → (execução) → Artifacts**.
2. Descriptografe: `gpg -d aprflow-AAAA-MM-DD.sql.gz.gpg | gunzip > aprflow.sql`
3. Num projeto Supabase vazio, rode o `aprflow.sql` no SQL Editor ou com `psql`.

## Atualizações

- Mudou `sql/02_funcoes.sql`? Rode o arquivo de novo no SQL Editor. Os dados não são afetados.
- Mudou algum arquivo do site? Basta enviar ao GitHub; o Pages publica em cerca de um minuto.

## Atualizar da versão 1 para a versão 2

1. **Supabase → SQL Editor:** rode de novo `sql/01_estrutura.sql` e depois `sql/02_funcoes.sql`. Confirme o aviso de operação destrutiva. Os dados existentes são mantidos.
2. **GitHub:** envie os arquivos alterados (Add file → Upload files), substituindo os antigos: `app.html`, `admin.html`, `README.md`, a pasta `assets` e a pasta `sql`. Não é preciso mexer em `config.js` nem na pasta `.github`.
3. Abra o site com **Ctrl + F5** para o navegador buscar os arquivos novos.

## Atualizar para a versão 3 (etapas e dados dos usuários)

1. **Supabase → SQL Editor:** rode de novo `sql/01_estrutura.sql` e depois `sql/02_funcoes.sql`. Os dados existentes são mantidos.
2. **GitHub:** envie os arquivos alterados, substituindo os antigos: `admin.html`, `verificar.html`, `README.md`, a pasta `assets` e a pasta `sql`.
3. Abra o site com **Ctrl + F5**.
4. No primeiro acesso, cada usuário completa CPF, função e, para administrador, gestor e técnico, o registro MTE ou CREA.

O que muda:
- Cadastro de usuários com CPF, função e registro profissional. Esses dados preenchem Elaborado por, Liberado por e Responsável pelo encerramento, sempre editáveis.
- Aba Riscos com a descrição das atividades por etapa: passo a passo, riscos, avaliação P × S por risco e medidas preventivas. Documentos antigos continuam com a tabela anterior.
- Novos riscos na lista: acidente de trânsito, furtos e roubos, batida contra.
- O histórico registra quem foi informado e quem registrou no sistema, quando forem pessoas diferentes.

## Versão 3.2 (fluxo do elaborador e do liberador)

1. **Supabase → SQL Editor:** rode `sql/01_estrutura.sql` e depois `sql/02_funcoes.sql`.
2. **GitHub:** envie `assets/js/editor.js` para a pasta `assets/js` e os dois SQL para a pasta `sql`.

Regras:
- O liberador consulta tudo e não altera a APR. A conferência, a validade, o "Liberado por" e o botão Liberar PT abrem para ele só depois que a APR está sem pendências e o elaborador assinou.
- O bloco "Elaborado por" só abre quando a APR (abas 01 a 06) está sem pendências. Alterar a APR depois de assinar remove a assinatura do elaborador (na tela e no servidor).
- O técnico pode suspender, retomar a suspensão que ele mesmo fez e encerrar.

## Versão 4 (quadros numerados, nova ordem das abas, validade de 12 horas)

1. **Supabase → SQL Editor:** rode só `sql/02_funcoes.sql`.
2. **GitHub:** envie os arquivos alterados para as mesmas pastas: `app.html`, `admin.html` e `verificar.html` na raiz; `assets/css/app.css`; `assets/js/editor.js`, `pdf.js`, `app.js`, `admin.js` e `api.js` em `assets/js`; `sql/02_funcoes.sql` e este README.

Regras:
- Ordem das abas: Identificação, Riscos, Atividades críticas, Medidas e EPI, Equipe, Emergência, Liberação da PT, Encerramento e Documento.
- Não há mais data de início e fim da execução. A validade começa no clique em **Liberar PT** e termina 12 horas depois. Todos os horários seguem o horário de Brasília e ficam no histórico.
- Medidas, EPI e EPC: se os riscos sugerirem itens e nada estiver marcado na lista, aparece uma pendência. Marcar qualquer item resolve.
- Encerramento com "Não concluído" exige o motivo nas observações.
- Rascunho ainda sem a assinatura do elaborador pode ser apagado de vez, sem passar pela lixeira. Podem apagar o gestor, o administrador e quem criou o documento.

## Versão 4.2 (assinaturas na liberação, telefones da empresa)

1. **Supabase → SQL Editor:** rode `sql/01_estrutura.sql` e depois `sql/02_funcoes.sql`.
2. **GitHub:** envie `app.html` e `admin.html` (raiz), `assets/css/app.css`, `assets/js/editor.js`, `app.js`, `admin.js` e `api.js`, os dois SQL e este README.

Regras:
- O técnico cadastra os executantes na aba 05. A ciência de cada executante é assinada na aba 07, no local, por quem libera.
- Aba 07: 1 Elaborado por → 2 Condições impeditivas → 3 Requisitos e conferências → 4 Executantes → 5 Validade → 6 Liberado por. O liberador assina por último (o servidor confere).
- O técnico também pode liberar a PT. O perfil Liberador continua só liberando, sem alterar a APR.
- APR alterada depois da assinatura do elaborador: todas as assinaturas (elaborador, executantes e liberador) e as conferências da liberação perdem o efeito. Conferência alterada depois da assinatura do liberador: só a assinatura dele perde o efeito.
- Cadastro da empresa: telefones de emergência e código do formulário entram automaticamente em cada APR nova. O gestor altera esses dois itens da própria empresa.
- Rascunho assinado pelo elaborador e sem pendências mostra "Pronto para liberar" na lista e o aviso verde na aba 07.

## Versão 4.3 (motivo da suspensão e da retomada)

1. **Supabase → SQL Editor:** rode só `sql/02_funcoes.sql`.
2. **GitHub:** envie `verificar.html` e este README (raiz), `assets/js/editor.js` e `pdf.js`, e `sql/02_funcoes.sql`.

Regras:
- Suspender e retomar exigem o motivo (conferido também no servidor).
- Documento e PDF ganham o quadro "Suspensões e retomadas", entre a Liberação e o Encerramento, com uma linha por suspensão.
- A página do QR code mostra o motivo da suspensão e, depois de retomada, a última retomada.

## Versão 4.4 (cabeçalho com as empresas separadas)

- Documento e PDF: blocos "Empresa executante", "Empresa da atividade (cliente)" e "Serviço". Sem dados do cliente, o bloco do cliente não aparece.
- Página do QR code: razão social da empresa executante; razão social, CNPJ e localização da empresa da atividade.

## Versão 4.5 (bibliotecas e fontes no próprio site)

- As bibliotecas (PDF, tabelas do PDF, QR code, ZIP) ficam em `assets/libs` e as fontes em `assets/fonts`, nas mesmas versões de antes. O site não depende mais do cdnjs nem do Google Fonts.
- Para funcionar, a rede do cliente precisa liberar só `aprflow.com.br` e o endereço do banco no Supabase. Busca de CEP (viacep.com.br, brasilapi.com.br) e mapa (Google Maps) são complementos: se forem bloqueados, o resto funciona.
- Nada muda no Supabase.

## Versão 4.6 (catálogo revisado, aba 03 obrigatória, treinamento e ASO por NR)

1. **Supabase → SQL Editor:** rode só `sql/02_funcoes.sql`.
2. **GitHub:** envie `assets/js/editor.js`, `assets/js/pdf.js`, `assets/css/app.css`, `sql/02_funcoes.sql` e este README.

Regras:
- Catálogo de riscos revisado (50 riscos), ligações com as atividades críticas, treinamentos e EPI conforme a planilha de 31/10/2026. Riscos e EPI em ordem alfabética.
- Aba 03: atividade sugerida pelos riscos e não marcada vira pendência; sai marcando a atividade ou clicando "Não se aplica" (registra quem e quando). O documento e o PDF mostram as atividades "Não se aplica". O servidor confere na liberação.
- Aba 05: para cada treinamento exigido pelos riscos ou atividades (NR-35, NR-10, NR-33), cada executante precisa de "Treinamento válido" e "ASO válido e apto para a NR". O servidor confere na liberação.

## Versão 4.7 (faixa de situação e duplicar na lista)

- Depois da liberação, uma faixa fixa abaixo das abas mostra a situação em todas as abas, sem sair da tela ao rolar: verde (liberada, com o tempo restante), amarela (menos de 1 hora), vermelha (suspensa, com o motivo), vermelho-escuro (vencida) e cinza (encerrada). Tocar na faixa leva à aba 07.
- As abas 07 e 08 abrem com o bloco da situação em destaque e os botões Suspender ou Retomar maiores.
- Lista de documentos: ícone "Duplicar para nova APR" em cada documento, só para técnico, gestor e administrador. A cópia vem sem assinaturas, conferências, liberação, suspensões e encerramento, com a data de elaboração de hoje.

## Versão 5 (visual novo, 29/12/2026)

1. **Supabase → SQL Editor:** rode só `sql/06_lista_documentos.sql`. O mesmo conteúdo já está no `02_funcoes.sql`, para instalações novas.
2. **GitHub:** envie as pastas `assets` e `sql` e os arquivos soltos do pacote.

- Letra Schibsted Grotesk, linhas finas no lugar de caixas, menu lateral no computador e embaixo no celular e no tablet. Cores e medidas ficam no início e no bloco VISUAL de `assets/css/app.css`.
- Lista por Hoje, Ontem e Antes, com o detalhe da situação e a quantidade em cada filtro. Sem o arquivo 06, só esses detalhes não aparecem.
- Abas do documento em lista, com o que falta em cada uma. Os botões Liberar PT e Encerrar PT ficam no rodapé.
- O documento, os PDFs, as regras de preenchimento e os dados não mudaram. As fontes Barlow e IBM Plex Mono continuam no site por causa do documento.
- Ao mudar um arquivo de `assets`, troque o número depois de `?v=` nas páginas, para o navegador não usar a versão antiga.

## Formulário de CAT (cat.aprflow.com.br)

O formulário público fica em outro repositório (`cat-aprflow`). Ele envia os dados e o atestado para a
função de servidor `cat`, que guarda tudo no mesmo projeto Supabase do APRFlow:

- tabela `cat_solicitacoes` (dados) e bucket privado `cat-atestados` (fotos e PDFs);
- nenhuma política de acesso: o formulário não lê nada, e só o administrador vê pelo menu **CAT**;
- aviso por e-mail a cada envio (Resend), sem dados de saúde;
- limite de 5 envios por hora por rede e 40 por dia, campo invisível contra robôs.

Atualizar: mudou `sql/04_cat.sql`? Rode de novo no SQL Editor. Mudou `supabase/functions/cat/index.ts`?
Cole de novo em **Edge Functions → cat → Code** e clique em **Deploy**.

O backup semanal inclui as tabelas da CAT, mas não os arquivos dos atestados (eles ficam no Storage).
