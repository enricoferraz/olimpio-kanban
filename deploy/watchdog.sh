#!/bin/bash
# Reinicia o servico se o healthz publico parar de responder. Idempotente.
set -u
if curl -fsS -m 10 -o /dev/null https://kanban.advs.ia.br/healthz; then exit 0; fi
logger -t kanban-watchdog 'healthz falhou, reiniciando olimpio-kanban'
systemctl restart olimpio-kanban
sleep 15
if curl -fsS -m 10 -o /dev/null https://kanban.advs.ia.br/healthz; then
  logger -t kanban-watchdog 'recuperado apos restart'
else
  logger -t kanban-watchdog 'continua falhando apos restart'
fi
