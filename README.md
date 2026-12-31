# Simulador de vol · Catalunya i Balears

P-51D Mustang, Supermarine Spitfire Mk IX, F-14B Tomcat i F/A-18F Super Hornet al navegador, sobre el relleu i les ortofotos reals de Catalunya i les Illes Balears. I cinc cotxes (Lancia Delta HF Integrale, Subaru Impreza, Toyota Celica GT-Four, Mini Cooper S de ral·li i MG MGB descapotable del 1969) per córrer dos trams de ral·li a les carreteres reals de Riudecanyes i de la Mussara. Tot funciona en local.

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

### Trams de ral·li (opcional)

```bash
npm run rally
npm run rally -- mussara
```

Cada tram baixa uns 100 MB o menys a `data/`: el traçat de les carreteres (OpenStreetMap), el relleu de 2 m i l'ortofoto de detall (IGN). El primer va del coll de la Teixeta a Riudecanyes per Duesaigües. El segon surt de prop de l'Aleixar, passa per Vilaplana i puja a la Mussara: 16,8 km, de 270 a 980 m d'altitud. Després, reinicia el simulador i tria un cotxe i un tram al menú.

El traçat, els revolts i els pendents són reals. L'amplada de la calçada, les tanques, els senyals i el públic s'han generat a partir d'aquestes dades, i la sortida i l'arribada són aproximades. La numeració, les matrícules i les tripulacions són inventades.

## A l'iPad, sense connexió

El simulador es pot instal·lar a l'iPad com una app web. Baixa els mapes un sol cop (uns 2,7 GB) i després funciona sense el Mac ni internet. Està pensat per a un iPad amb xip M1 o posterior i una versió recent d'iPadOS.

L'iPad només desa apps web que arriben per una connexió xifrada. Per això es fa servir [Tailscale](https://tailscale.com/download), una xarxa privada entre els teus dispositius. Només cal per descarregar i actualitzar.

1. Instal·la Tailscale al Mac i a l'iPad, i inicia sessió als dos amb el mateix compte.
2. Al Mac, fes doble clic a `Preparar iPad.command`. Si surt un enllaç, obre'l i accepta activar HTTPS. El nom del Mac a Tailscale quedarà en un registre públic de certificats: si hi surt el teu nom, canvia'l abans.
3. A l'iPad, obre amb el Safari l'adreça `https://…ts.net` que surt al Mac.
4. Toca Compartir i «Afegir a la pantalla d'inici». Obre'l des de la icona nova.
5. Toca «Descarregar-ho tot» i deixa la pantalla encesa fins que acabi. Si es talla, continua on era.

Quan hi hagi canvis, torna a obrir `Preparar iPad.command`: al menú de l'iPad sortirà «Hi ha una versió nova».

Els cotxes es poden conduir amb els dits: volant a l'esquerra i pedals a la dreta. Per als avions cal un comandament. En una zona sense foto fina desada es veu la imatge de satèl·lit, més borrosa. Al menú, «Mostrar els fotogrames» ensenya si va fluid.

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

Amb qualsevol dels cotxes:

| Control | Comandament | Teclat |
|---|---|---|
| Direcció | Palanca esquerra | ← → |
| Gas / fre | R2 / L2 | ↑ ↓ |
| Marxa enrere | L2 amb el cotxe aturat | ↓ amb el cotxe aturat |
| Fre de mà | A | Espai |
| Canvi manual | R1 puja, L1 baixa | E puja, Q baixa |
| Automàtic / manual | Creueta → | X |
| Tornar a la carretera (+10 s) | Creueta ↓ | R |
| Llums · veu del copilot | Creueta ↑ · creueta ← | L · V |
| Vista | Y | C |

Les notes van de P (paella) i 1 (molt tancada) a 5 (molt oberta). El copilot les canta si el Mac té una veu en català instal·lada; si no, surten només a la pantalla.

Al portaavions: posa gas a fons i prem A (o Espai) per saludar i sortir. Prop del vaixell, el tren baixa també el ganxo (tecla J per separat). B (o T) amb el tren fora acobla l'aproximació automàtica. Un cop aturat pel cable, treu gas i torna a prémer A per tornar a la catapulta.

Si algun botó no respon com toca, fes servir «Calibrar el comandament» al menú. Les tecles també hi surten llistades.

## Què se simula

- **Vol:** sis graus de llibertat, sustentació per seccions d'ala, pèrdua, efecte terra, parell i flux de l'hèlix, tren i frens.
- **Motor:** Merlin V-1650-7 amb compressor de dues velocitats i hèlix de velocitat constant. La temperatura, la pressió i la humitat canvien la potència i el consum; hi ha gel al carburador, escalfament i desgast.
- **F-14B Tomcat:** ala de geometria variable segons el programa Mach, slats i flaps de maniobra, spoilers i estabilitzadors diferencials, resistència transsònica, dos F110-GE-400 independents amb postcombustió, HUD col·limat, VDI, HSD i índex d'angle d'atac. Els tests el comparen amb rangs basats en xifres publicades. No hi ha armament funcional.
- **Spitfire Mk IX:** ala el·líptica, Merlin 66 amb compressor de dues velocitats, flaps pneumàtics de dues posicions, tren estret i dipòsits en galons imperials. La cabina porta el quadre de vol sense visibilitat de sis instruments, la brúixola P8, el visor reflector GM2 i l'empunyadura de pala.
- **F/A-18F Super Hornet:** comandaments elèctrics amb límit d'angle d'atac i de càrrega, vores d'atac i flaps programats, alerons abatibles, frenada amb timons i alerons, dos F414-GE-400 i condensació sobre les extensions de l'ala. A la cabina, HUD, dues DDI, UFCD, pantalla central amb mapa mòbil d'imatge de satèl·lit i IFEI mostren dades vives del simulador. Els míssils i l'armament són decoratius.
- **Lancia Delta HF Integrale:** quatre rodes motrius amb repartiment 47/53, motor turbo amb retard de resposta, sis marxes, suspensió independent i pneumàtics amb lliscament combinat sobre asfalt, grava i mullat. Accelera de 0 a 100 km/h en 4,4 s i arriba a 191 km/h. Els cops fan perdre potència i adherència. Hi ha cronòmetre, dos parcials i millor temps desat.
- **Subaru Impreza Grup A:** comparteix el model físic del Delta, amb motor bòxer turbo, centre de masses més baix, repartiment 45/55 i sis marxes curtes. Accelera de 0 a 100 km/h en 4,7 s i arriba a 193 km/h. Té quadre digital, so propi de motor bòxer i millor temps a part.
- **Toyota Celica GT-Four (ST185) Grup A:** quatre rodes motrius i motor turbo. Accelera de 0 a 100 km/h en 4,5 s i arriba a 195 km/h. De nit aixeca els fars escamotejables.
- **Mini Cooper S de ral·li (1966):** tracció davantera, 810 kg i quatre marxes. Accelera de 0 a 100 km/h en 11 s i arriba a 164 km/h. Porta velocímetre central, comptaquilòmetres mecànic i quatre fars suplementaris que es destapen de nit.
- **MG MGB Roadster (1969):** cotxe de carrer vermell i descapotat, amb tracció al darrere, quatre marxes i rodes de raigs. Accelera de 0 a 100 km/h en 12,3 s i arriba a 170 km/h.
- **Millors temps:** cada cotxe té el seu a cada tram.
- **Imatge:** ombres del sol en quatre mapes (de l'arbre del costat a la muntanya de 15 km enllà), oclusió ambiental, exposició que s'adapta a l'ombra, rajos de sol, desenfocament de moviment i miralls amb imatge real als cotxes i als dos caces. La qualitat «Fluida» del menú desactiva els efectes més cars, i la resolució baixa sola si la GPU no arriba als 60 fps.
- **Portaavions:** navega cap al vent entre Barcelona i Mallorca i es balanceja amb la mar. Té tres catapultes, quatre cables, pista obliqua a 9°, bola òptica a 3,5°, avisos i nota de l'LSO i aproximació automàtica (ACLS). Al menú, tria l'F-14 o l'F/A-18F i «Portaavions, catapulta» o «Portaavions, final 3 NM».
- **Meteorologia:** vent, ràfegues, turbulència, tèrmiques, ones de muntanya, pluja, tempestes i boira. «Temps real» fa servir les dades actuals d'Open-Meteo.

## Proves

```bash
npm test
```

## Dades

Relleu: AWS Terrain Tiles (Mapzen). Ortofoto: PNOA, © Instituto Geográfico Nacional de España (CC BY 4.0). Satèl·lit: Sentinel-2 cloudless, © EOX. Carreteres i edificis del tram de ral·li: © col·laboradors d'OpenStreetMap (ODbL). Relleu de 2 m del tram: © Instituto Geográfico Nacional (CC BY 4.0). Edificis de les ciutats: Dirección General del Catastro (dades transformades). Aeroports: OurAirports. Meteorologia: Open-Meteo. Motor 3D: three.js.

Els models de vol i de conducció són aproximacions per a simulació i no serveixen per a formació.
