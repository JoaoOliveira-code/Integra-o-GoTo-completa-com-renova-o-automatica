# GoTo Connect Integration 🚀

Este projeto é uma solução de middleware e interface de usuário para a gestão de telefonia IP via **GoTo Connect API**. Ele foi desenvolvido para otimizar a operação de telemarketing da **UseCorp**, permitindo discagem rápida, alternância de ramais e persistência de autenticação de longo prazo.

## 🛠️ Tecnologias Utilizadas

* **Backend:** Node.js, Express.js
* **Frontend:** Vanilla JavaScript, CSS3, HTML5
* **Integração:** GoTo Connect API (OAuth2, Voice API, Users API)
* **Persistência:** File System (JSON) e LocalStorage

## ✨ Funcionalidades Principais

### 1. Piloto Automático de Autenticação (OAuth2 Resilience)
Diferente de integrações simples, este sistema possui um motor de renovação automática.
* **Persistência em Disco:** As chaves são salvas em um "cofre" (`tokens_backup.json`) para sobreviver a reinicializações do servidor.
* **Auto-Refresh:** Se o `access_token` expirar durante uma chamada de API, o backend detecta o erro 401, utiliza o `refresh_token` para gerar novas chaves e completa a requisição original de forma transparente para o usuário.

### 2. Gestão Dinâmica de Ramais
* Interface para listagem de todas as linhas disponíveis na conta GoTo.
* Capacidade de definir um "Ramal Padrão" por navegador via LocalStorage.
* Status em tempo real (LED Indicator) que valida se o ramal selecionado possui uma sessão ativa no servidor.

### 3. Painel de Histórico e Contexto
* Modal flutuante que exibe o histórico cronológico de interações com o cliente.
* Integração com logs de chamadas para facilitar o acompanhamento de leads.

## 🚀 Como Instalar e Rodar

1.  **Clonar o repositório:**
    ```bash
    git clone [https://github.com/seu-usuario/projeto-goto.git](https://github.com/seu-usuario/projeto-goto.git)
    cd projeto-goto
    ```

2.  **Instalar dependências:**
    ```bash
    npm install
    ```

3.  **Configurar variáveis de ambiente:**
    Crie um arquivo `.env` na raiz com:
    ```env
    GOTO_CLIENT_ID=seu_client_id
    GOTO_CLIENT_SECRET=seu_client_secret
    GOTO_REDIRECT_URI=[http://127.0.0.1:5175/oauth/callback](http://127.0.0.1:5175/oauth/callback)
    ```

4.  **Iniciar o servidor:**
    ```bash
    node server.js
    ```

## 🔒 Segurança

Este repositório utiliza um arquivo `.gitignore` para garantir que informações sensíveis como chaves de acesso (`tokens_backup.json`) e credenciais (`.env`) nunca sejam expostas publicamente.

---
Desenvolvido por **João Oliveira**.