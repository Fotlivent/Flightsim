# Simulador de vol · Catalunya i Balears

P-51D Mustang, Supermarine Spitfire Mk IX, F-14B Tomcat i F/A-18F Super Hornet al navegador, sobre el relleu i les ortofotos reals de Catalunya i les Illes Balears. Tot funciona en local.

## Engegar-lo

Doble clic a `Iniciar Mustang.command`, o bé:

```bash
npm install
npm run data
npm start
```

`npm run data` només cal el primer cop: baixa uns 380 MB a `data/`, que no es puja al repositori. S'obre a `http://localhost:5151`. Cal Node 20 o superior i, preferiblement, Chrome.

En volar, el detall fi del terreny (PNOA) es baixa d'internet i queda desat a `data/`. Sense connexió es vola igual, amb imatge de satèl·lit menys detallada.

### Ciutats en 3D (opcional)

```bash
npm run city
```

Baixa del Cadastre (uns 140 MB) la planta i els pisos de cada edifici de Barcelona i l'entorn, Girona, Tarragona, Lleida i Palma, i en munta gairebé 800.000 volums. Ocupa uns 3 GB a `data/`; un cop acabat, `data/cadastre` (2,2 GB) es pot esborrar. Després, reinicia el simulador.

La planta i el nombre de pisos són reals i les teulades porten l'ortofoto. L'alçada es calcula a partir dels pisos, i les façanes són generades, no fotografiades. No es fa servir Google Earth perquè les [Photorealistic 3D Tiles no estan disponibles](https://developers.google.com/maps/comms/eea/map-tiles) per a comptes de facturació de l'Espai Econòmic Europeu.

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

Amb l'F-14 canvien aquests:

| Control | Acció |
|---|---|
| R2 | El gas s'atura a potència militar (MIL). Deixa'l anar i torna a prémer per a la postcombustió |
| Creueta → | Fre aerodinàmic |
| Creueta ← | Fletxa de l'ala: automàtica, 68°, 45°. Amb els flaps fora, l'ala queda bloquejada a 20° |
| Clic palanca esquerra | A terra, engegar motors. En vol, gas automàtic (amb el tren fora manté 15 unitats d'angle d'atac) |

Amb l'F/A-18F valen els mateixos que amb l'F-14, excepte la creueta ←, que canvia la pàgina de la pantalla central (HSI amb mapa, motors, comandaments de vol, combustible). Amb el tren fora, el gas automàtic manté 8,1° d'angle d'atac.

Al portaavions: posa gas a fons i prem A (o Espai) per saludar i sortir. Prop del vaixell, el tren baixa també el ganxo (tecla J per separat). B (o T) amb el tren fora acobla l'aproximació automàtica. Un cop aturat pel cable, treu gas i torna a prémer A per tornar a la catapulta.

Si algun botó no respon com toca, fes servir «Calibrar el comandament» al menú. Les tecles també hi surten llistades.

## Què se simula

- **Vol:** sis graus de llibertat, sustentació per seccions d'ala, pèrdua, efecte terra, parell i flux de l'hèlix, tren i frens.
- **Motor:** Merlin V-1650-7 amb compressor de dues velocitats i hèlix de velocitat constant. La temperatura, la pressió i la humitat canvien la potència i el consum; hi ha gel al carburador, escalfament i desgast.
- **F-14B Tomcat:** ala de geometria variable segons el programa Mach, slats i flaps de maniobra, spoilers i estabilitzadors diferencials, resistència transsònica, dos F110-GE-400 independents amb postcombustió, HUD col·limat, VDI, HSD i índex d'angle d'atac. Els tests el comparen amb rangs basats en xifres publicades. No hi ha armament funcional.
- **Spitfire Mk IX:** ala el·líptica, Merlin 66 amb compressor de dues velocitats, flaps pneumàtics de dues posicions, tren estret i dipòsits en galons imperials. La cabina porta el quadre de vol sense visibilitat de sis instruments, la brúixola P8, el visor reflector GM2 i l'empunyadura de pala.
- **F/A-18F Super Hornet:** comandaments elèctrics amb límit d'angle d'atac i de càrrega, vores d'atac i flaps programats, alerons abatibles, frenada amb timons i alerons, dos F414-GE-400 i condensació sobre les extensions de l'ala. A la cabina, HUD, dues DDI, UFCD, pantalla central amb mapa mòbil d'imatge de satèl·lit i IFEI mostren dades vives del simulador. Els míssils i l'armament són decoratius.
- **Portaavions:** navega cap al vent entre Barcelona i Mallorca i es balanceja amb la mar. Té tres catapultes, quatre cables, pista obliqua a 9°, bola òptica a 3,5°, avisos i nota de l'LSO i aproximació automàtica (ACLS). Al menú, tria l'F-14 o l'F/A-18F i «Portaavions, catapulta» o «Portaavions, final 3 NM».
- **Meteorologia:** vent, ràfegues, turbulència, tèrmiques, ones de muntanya, pluja, tempestes i boira. «Temps real» fa servir les dades actuals d'Open-Meteo.

## Proves

```bash
npm test
```

## Dades

Relleu: AWS Terrain Tiles (Mapzen). Ortofoto: PNOA, © Instituto Geográfico Nacional de España (CC BY 4.0). Satèl·lit: Sentinel-2 cloudless, © EOX. Edificis: Dirección General del Catastro (dades transformades). Aeroports: OurAirports. Meteorologia: Open-Meteo. Motor 3D: three.js.

El model de vol és una aproximació per a simulació i no serveix per a formació aeronàutica.
