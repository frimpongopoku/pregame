// Speed-test servers (Ookla network) in each city where EA FC 27 has a game data center.
// Fortnite cities are a subset. Hosts answer WebSocket PING/PONG on port 8080.
// Order = nearest first from a West Africa test, so close results show up first.
const CITIES = [
  { city: "Lagos", cc: "NG", hosts: ["speed.mainonecable.com:8080", "speedtest-los.melbicom.net.prod.hosts.ooklaserver.net:8080", "speedtest-los.openaccessmetro.net.prod.hosts.ooklaserver.net:8080", "ng-speedtest.sitehub.com.ng.prod.hosts.ooklaserver.net:8080"] },
  { city: "Madrid", cc: "ES", hosts: ["speedtest.excom.net.prod.hosts.ooklaserver.net:8080", "speedtest-mad.melbicom.net:8080", "speedtest1.co-fi.es.prod.hosts.ooklaserver.net:8080", "testvelocidadmad.simyo.es:8080"] },
  { city: "Johannesburg", cc: "ZA", hosts: ["speedtest.rocketnet.co.za.prod.hosts.ooklaserver.net:8080", "speedtestjhb.cellc.co.za:8080", "speedtest-isando-pri.rsaweb.co.za.prod.hosts.ooklaserver.net:8080", "tengig.cisp.co.za.prod.hosts.ooklaserver.net:8080"] },
  { city: "London", cc: "GB", hosts: ["speedtest2.networks.bt.com:8080", "speedtest.aquiss.net:8080", "speedtest.toob.co.uk:8080", "ookla.scaleblade.com:8080"] },
  { city: "Paris", cc: "FR", hosts: ["speedtest-ookla-par.as62000.net.prod.hosts.ooklaserver.net:8080", "speedtest.lekloud.net.prod.hosts.ooklaserver.net:8080", "speedperf.axione.fr.prod.hosts.ooklaserver.net:8080", "speedtest.pa10.fdcservers.net:8080"] },
  { city: "Milan", cc: "IT", hosts: ["speedtest.cdlan.net.prod.hosts.ooklaserver.net:8080", "ookla-mi01.nexim.it.prod.hosts.ooklaserver.net:8080", "speedtestmi1.telecomitalia.it.prod.hosts.ooklaserver.net:8080", "st06.mynet.it:8080"] },
  { city: "Frankfurt", cc: "DE", hosts: ["speedtest.fra.plusnet.de.prod.hosts.ooklaserver.net:8080", "armageddon.uvensys.de:8080", "speedtest-fra.melbicom.net:8080", "speedtest.58243.as.prod.hosts.ooklaserver.net:8080"] },
  { city: "Dublin", cc: "IE", hosts: ["speedtest.three.ie.prod.hosts.ooklaserver.net:8080", "sky-speed-dublin.fxp0.net.prod.hosts.ooklaserver.net:8080", "speedtest1.blacknight.ie.prod.hosts.ooklaserver.net:8080", "speedtest1.eir.ie.prod.hosts.ooklaserver.net:8080"] },
  { city: "Amsterdam", cc: "NL", hosts: ["drtvpdspeedtestb.voiped.com.prod.hosts.ooklaserver.net:8080", "speedtest.ams.fdcservers.net:8080", "nl.blackhost.network.prod.hosts.ooklaserver.net:8080", "speedtest.ams.t-mobile.nl.prod.hosts.ooklaserver.net:8080"] },
  { city: "Warsaw", cc: "PL", hosts: ["pl-lg.h2.nexus:8080", "speedtest.war.fdcservers.net:8080", "smtest.supermedia.pl.prod.hosts.ooklaserver.net:8080", "war.speedtest.gslnetworks.com.prod.hosts.ooklaserver.net:8080"] },
  { city: "Helsinki", cc: "FI", hosts: ["speedtest-helsinki.lounea.fi.prod.hosts.ooklaserver.net:8080", "speedtest2.saunalahti.fi.prod.hosts.ooklaserver.net:8080", "speedtest.valoonet.fi:8080", "speedtest-hki.retn.net.prod.hosts.ooklaserver.net:8080"] },
  { city: "Istanbul", cc: "TR", hosts: ["st-atakoy-1.turksatkablo.com.tr.prod.hosts.ooklaserver.net:8080", "speedtest.kapteyan.com.tr:8080", "speedtest.turk.net:8080", "speedtest1.atlantisnet.com.tr.prod.hosts.ooklaserver.net:8080"] },
  { city: "Tel Aviv", cc: "IL", hosts: ["speedtest.il-ta.kamatera.com.prod.hosts.ooklaserver.net:8080", "speedtest2n.partner.co.il.prod.hosts.ooklaserver.net:8080", "speedtest4.pelephone.net.il.prod.hosts.ooklaserver.net:8080", "fibertest.bezeq.co.il:8080"] },
  { city: "Ashburn", cc: "US", hosts: ["speedtest01.srv.asbnva.alticeusa.net.prod.hosts.ooklaserver.net:8080", "ashbn-va.speedtest.shentel.net.prod.hosts.ooklaserver.net:8080", "speedtest-server-ash.starry.com.prod.hosts.ooklaserver.net:8080", "ashburn.va.speedtest.frontier.com:8080"] },
  { city: "Miami", cc: "US", hosts: ["miaspeedtest.blackburn-pr.com.prod.hosts.ooklaserver.net:8080", "st1.cfhcable.net.prod.hosts.ooklaserver.net:8080", "speed1.airtek.com.ve.prod.hosts.ooklaserver.net:8080", "miami.fl.speedtest.frontier.com:8080"] },
  { city: "Buenos Aires", cc: "AR", hosts: ["medidor-de-velocidad.movistar.com.ar.prod.hosts.ooklaserver.net:8080", "st-cabasur.cablevisionfibertel.com.ar:8080", "speedtestbue.cabase.org.ar:8080", "spt-eze1.edgeuno.com:8080"] },
  { city: "Dallas", cc: "US", hosts: ["speedtestdfw.gethotwired.com.prod.hosts.ooklaserver.net:8080", "speedtest-dallas.swyftfiber.com.prod.hosts.ooklaserver.net:8080", "speedtest.dallas.xiber.net:8080", "dallas.tx.speedtest.frontier.com:8080"] },
  { city: "Des Moines", cc: "US", hosts: ["speedtest2.aureon.com:8080", "speedtest-dsm.cowboyhosting.com.prod.hosts.ooklaserver.net:8080", "des-moines.speedtest.centurylink.net:8080"] },
  { city: "Dammam", cc: "SA", hosts: ["dam.myspeed.net.sa.prod.hosts.ooklaserver.net:8080", "dam-speedtest.saudi.net.sa:8080", "khobar-speedtest.saudi.net.sa:8080", "khobar.myspeed.net.sa.prod.hosts.ooklaserver.net:8080"] },
  { city: "Mexico City", cc: "MX", hosts: ["speedtest-cdmx.vinoc.mx.prod.hosts.ooklaserver.net:8080", "alboli-speedtest1.totalplay.com.mx.prod.hosts.ooklaserver.net:8080", "speed1.stafemex.attmex.mx:8080", "speedtest.sevilla.izzi.mx.prod.hosts.ooklaserver.net:8080"] },
  { city: "Los Angeles", cc: "US", hosts: ["la-ookla.geolinks.com.prod.hosts.ooklaserver.net:8080", "speedtestla.gethotwired.com.prod.hosts.ooklaserver.net:8080", "losangeles.ca.speedtest.frontier.com:8080", "speedtest.5x5tele.com.prod.hosts.ooklaserver.net:8080"] },
  { city: "Manama", cc: "BH", hosts: ["speedtest2.stc.com.bh.prod.hosts.ooklaserver.net:8080", "speedtest.nuetel.com.prod.hosts.ooklaserver.net:8080", "speedtest.viacloud.com.prod.hosts.ooklaserver.net:8080", "sp1.etisalcom.com.prod.hosts.ooklaserver.net:8080"] },
  { city: "Mumbai", cc: "IN", hosts: ["wipl-speedtest.wipl.online.prod.hosts.ooklaserver.net:8080", "speedtest.jprdigital.in.prod.hosts.ooklaserver.net:8080", "speedtest.netfix.org.in.prod.hosts.ooklaserver.net:8080", "7starinternet.com.prod.hosts.ooklaserver.net:8080"] },
  { city: "Portland", cc: "US", hosts: ["stosat-bvrt-01.sys.comcast.net.prod.hosts.ooklaserver.net:8080", "backbone.pdx.fiberfi.net.prod.hosts.ooklaserver.net:8080", "ptldor-speedtest-ookla-01.st.charter.com:8080", "portland.speedtest.centurylink.net:8080"] },
  { city: "Singapore", cc: "SG", hosts: ["speedtest2.pacificinternet.com.prod.hosts.ooklaserver.net:8080", "speedtest.myrepublic.com.sg:8080", "speedtest.sg.fdcservers.net:8080", "sg3.speedtest.gslnetworks.com.prod.hosts.ooklaserver.net:8080"] },
  { city: "Dubai", cc: "AE", hosts: ["dxbsouth.speedtest.du.ae.prod.hosts.ooklaserver.net:8080", "speedtest1.etisalat.ae:8080"] },
  { city: "Lima", cc: "PE", hosts: ["speedtest.wowperu.pe.prod.hosts.ooklaserver.net:8080", "speedtest.gpon.pe:8080", "medidor.win.pe.prod.hosts.ooklaserver.net:8080", "speedtest3.loanetwork.pe.prod.hosts.ooklaserver.net:8080"] },
  { city: "Santiago", cc: "CL", hosts: ["speedtest-h5-10g.movistarplay.cl.prod.hosts.ooklaserver.net:8080", "sp10.wom.cl.prod.hosts.ooklaserver.net:8080", "speedtest.mundonet.cl.prod.hosts.ooklaserver.net:8080", "speedtest-stgo.mundopacifico.cl:8080"] },
  { city: "Hong Kong", cc: "HK", hosts: ["hkspeedtest.netvigator.com.prod.hosts.ooklaserver.net:8080", "csl.hkspeedtest.com.prod.hosts.ooklaserver.net:8080", "speedtest.hk.aixxycode.id:8080", "speedtestbb.hk.chinamobile.com:8080"] },
  { city: "São Paulo", cc: "BR", hosts: ["velocimetro.hackstation.com.br:8080"] },
  { city: "Tokyo", cc: "JP", hosts: ["speed.udx.icscoe.jp:8080", "ty-bgp-speedtest.nearoute.io.prod.hosts.ooklaserver.net:8080", "speedtest.hnd.fdcservers.net:8080", "tyo.speedtest.contabo.net:8080"] },
  { city: "Sydney", cc: "AU", hosts: ["pauseq4vost1.datamossa.cloud.prod.hosts.ooklaserver.net:8080", "speedtest.syd.mhn.cloud.prod.hosts.ooklaserver.net:8080", "sydspeedtest.rackdog.com.prod.hosts.ooklaserver.net:8080", "speedtest-sydney.optusnet.com.au:8080"] },
];

// Fortnite matchmaking regions and the subregion cities Epic runs them from.
const FORTNITE = [
  { region: "Europe", place: "UK", city: "London" },
  { region: "Europe", place: "Germany", city: "Frankfurt" },
  { region: "Europe", place: "France", city: "Paris" },
  { region: "Middle East", place: "Bahrain", city: "Manama" },
  { region: "Middle East", place: "Israel", city: "Tel Aviv" },
  { region: "Middle East", place: "India", city: "Mumbai" },
  { region: "NA-East", place: "Virginia", city: "Ashburn" },
  { region: "NA-Central", place: "Texas", city: "Dallas" },
  { region: "NA-West", place: "Oregon", city: "Portland" },
  { region: "NA-West", place: "California", city: "Los Angeles" },
  { region: "Brazil", place: "São Paulo", city: "São Paulo" },
  { region: "Asia", place: "Japan", city: "Tokyo" },
  { region: "Oceania", place: "Australia", city: "Sydney" },
];

if (typeof module !== 'undefined') module.exports = { CITIES, FORTNITE };
