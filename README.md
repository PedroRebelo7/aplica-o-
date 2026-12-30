# Global Health

Registo de peso, sinais vitais (tensão arterial, frequência cardíaca, saturação de oxigénio, glicemia capilar e temperatura), medicação, corridas, análises e agenda. Instala-se no telemóvel e funciona sem internet.

App: https://pedrorebelo7.github.io/aplica-o-/

Os dados ficam guardados apenas no navegador do dispositivo.
Se limpares os dados do Chrome ou mudares de telemóvel, perdem-se.

Em **Análises** → **Importar PDF**, o relatório é lido no próprio dispositivo com o [pdf.js](https://mozilla.github.io/pdf.js/) (6.5.438, licença Apache 2.0, em `pdfjs/`). O ficheiro não é enviado nem guardado.

Em **Agenda** → **Importar calendário (.ics)**, os eventos exportados do Google Calendar são lidos e guardados só no dispositivo. Cada importação substitui a anterior.

Cópia de segurança (não inclui a agenda): **Peso** → **Importar ou guardar cópia** → **Copiar cópia de segurança**.
Não ponhas dados pessoais neste repositório, porque é público.
