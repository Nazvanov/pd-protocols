# pd-protocols

Курсовой проект по теме «Исследование протоколов обмена персональными данными
в блокчейн-системах на основе классической и пост-квантовой криптографии».

## Содержимое репозитория

- реализация протоколов 1 и 4 на Solidity (контракт Exchange.sol);
- клиентские криптомодули: классика (ECDH, ECDSA, AES-256-GCM)
  и постквантовый вариант (ML-KEM-768, ML-DSA-65);
- формальные модели протоколов для Tamarin Prover;
- скрипты измерений, словарной атаки и построения графиков;
- результаты измерений: газ, время, размеры транзакций.

## Папки

- contracts/ — смарт-контракт;
- lib/ — криптомодули;
- scripts/ — скрипты проверок и измерений;
- test/ — тесты протоколов;
- tamarin/ — модели протоколов (.spthy);
- results/ — gas.csv, timing.csv, графики.

## Окружение

- Node.js 22.24.0, Hardhat 2.30.0, solc 0.8.20 (оптимизатор 200 прогонов);
- hardfork prague, лимит газа блока 300 млн;
- noble-post-quantum 0.8.0, ethers 6.17.0;
- Tamarin Prover 1.12.0 (WSL2, Ubuntu).

## Запуск

    npm install
    node scripts/check-crypto.mjs
    npx hardhat test
    npx hardhat run scripts/measure.js
    node scripts/aggregate.js
    node scripts/dictionary-attack.mjs
    node scripts/graphs.mjs

Проверка моделей:

    tamarin-prover --prove tamarin/protocol1_base.spthy

## Источник протоколов

Ishchukova E. Cryptographic Protocols for Blockchain Systems, Including Protocols for Ensuring the Quantum Stability of Blockchain Systems and Platforms / E. Ishchukova, K. Romanenko, S. Petrenko, A. Petrenko, A. Nekrasov // Sci. – 2026. – Vol. 8, № 7. – Art. 164. – DOI 10.3390/sci8070164.
