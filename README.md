# Mustang · Catalunya i Balears

Simulador de vol d'un P-51D Mustang al navegador, sobre el relleu i les ortofotos reals de Catalunya i les Illes Balears. Tot funciona en local.

## Engegar-lo

Doble clic a `Iniciar Mustang.command`, o bé:

```bash
npm install
npm run data
npm start
```

`npm run data` només cal el primer cop: baixa uns 380 MB a `data/`, que no es puja al repositori. S'obre a `http://localhost:5151`. Cal Node 20 o superior i, preferiblement, Chrome.

En volar, el detall fi del terreny (PNOA) es baixa d'internet i queda desat a `data/`. Sense connexió es vola igual, amb imatge de satèl·lit menys detallada.

## Comandament (SteelSeries Nimbus+)

| Control | Acció |
|---|---|
| Palanca esquerra | Capcineig i balanceig |
| Palanca dreta | Mirar al voltant |
| R2 / L2 | Més / menys gas |
| R1 / L1 | Timó dreta / esquerra |
| A · B · X · Y | Frens · pilot automàtic · tren · canviar de vista |
| Creueta ↑ ↓ | Pujar / baixar flaps |
| Creueta ← → | RPM de l'hèlix |
| Clic palanca esquerra / dreta | Engegar motor / centrar vista |
| ••• · ≡ | Mapa · pausa i menú |

Si algun botó no respon com toca, fes servir «Calibrar el comandament» al menú. Les tecles també hi surten llistades.

## Què se simula

- **Vol:** sis graus de llibertat, sustentació per seccions d'ala, pèrdua, efecte terra, parell i flux de l'hèlix, tren i frens.
- **Motor:** Merlin V-1650-7 amb compressor de dues velocitats i hèlix de velocitat constant. La temperatura, la pressió i la humitat canvien la potència i el consum; hi ha gel al carburador, escalfament i desgast.
- **Meteorologia:** vent, ràfegues, turbulència, tèrmiques, ones de muntanya, pluja, tempestes i boira. «Temps real» fa servir les dades actuals d'Open-Meteo.

## Proves

```bash
npm test
```

## Dades

Relleu: AWS Terrain Tiles (Mapzen). Ortofoto: PNOA, © Instituto Geográfico Nacional de España (CC BY 4.0). Satèl·lit: Sentinel-2 cloudless, © EOX. Aeroports: OurAirports. Meteorologia: Open-Meteo. Motor 3D: three.js.

El model de vol és una aproximació per a simulació i no serveix per a formació aeronàutica.
