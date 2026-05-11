
/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
DROP TABLE IF EXISTS `auditoria`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `auditoria` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) DEFAULT NULL,
  `accion` varchar(80) NOT NULL,
  `detalle` text DEFAULT NULL,
  `ip` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_creado` (`creado_en`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `auditoria` DISABLE KEYS */;
/*!40000 ALTER TABLE `auditoria` ENABLE KEYS */;
DROP TABLE IF EXISTS `avatares_catalogo`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `avatares_catalogo` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  `imagen_url` varchar(500) DEFAULT NULL,
  `costo_monedas` int(11) DEFAULT 0,
  `costo_puntos` int(11) DEFAULT 0,
  `es_gratis` tinyint(1) DEFAULT 0,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `avatares_catalogo` DISABLE KEYS */;
INSERT INTO `avatares_catalogo` VALUES (1,'gratis','','/imagenes/avatares/1777941428364-gratis.png',0,0,1,1,'2026-05-04 12:55:08'),(2,'Explorador','exploorador','/imagenes/avatares/1777941655948-explorador.png',100,0,0,1,'2026-05-04 12:55:08'),(3,'Arqueologo','','/imagenes/avatares/1777942538463-arqueologo.png',100,0,0,1,'2026-05-04 12:55:08'),(4,'Historiador',NULL,'/imagenes/avatares/historiador.svg',0,0,1,1,'2026-05-04 12:55:08'),(5,'Guardian Muisca',NULL,'/imagenes/avatares/guardian-muisca.svg',0,0,1,1,'2026-05-04 12:55:08'),(6,'Cacique',NULL,'/imagenes/avatares/cacique.svg',0,0,1,1,'2026-05-04 12:55:08'),(7,'Sol de Sogamoso',NULL,'/imagenes/avatares/sol-sogamoso.svg',0,0,1,1,'2026-05-04 12:55:08');
/*!40000 ALTER TABLE `avatares_catalogo` ENABLE KEYS */;
DROP TABLE IF EXISTS `avatares_desbloqueados`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `avatares_desbloqueados` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `avatar_id` int(11) NOT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_user_avatar` (`usuario_id`,`avatar_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `avatares_desbloqueados` DISABLE KEYS */;
INSERT INTO `avatares_desbloqueados` VALUES (1,4,1,'2026-05-04 20:02:22');
/*!40000 ALTER TABLE `avatares_desbloqueados` ENABLE KEYS */;
DROP TABLE IF EXISTS `calificaciones`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `calificaciones` (
  `trabajo_id` int(11) NOT NULL,
  `profesor_id` int(11) NOT NULL,
  `estrellas` tinyint(4) NOT NULL,
  `comentario` text DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  `actualizado_en` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`trabajo_id`,`profesor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `calificaciones` DISABLE KEYS */;
/*!40000 ALTER TABLE `calificaciones` ENABLE KEYS */;
DROP TABLE IF EXISTS `colegios`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `colegios` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(150) NOT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `colegios` DISABLE KEYS */;
INSERT INTO `colegios` VALUES (1,'Inceandes','2026-05-04 12:55:07'),(2,'Sugamuxi','2026-05-04 12:55:07'),(3,'San Martin de Tours','2026-05-04 12:55:07');
/*!40000 ALTER TABLE `colegios` ENABLE KEYS */;
DROP TABLE IF EXISTS `comentarios_sitio`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `comentarios_sitio` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) DEFAULT NULL,
  `nombre` varchar(150) DEFAULT NULL,
  `mensaje` text NOT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_creado` (`creado_en`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `comentarios_sitio` DISABLE KEYS */;
/*!40000 ALTER TABLE `comentarios_sitio` ENABLE KEYS */;
DROP TABLE IF EXISTS `comentarios_visitantes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `comentarios_visitantes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `trabajo_id` int(11) NOT NULL,
  `nombre` varchar(150) NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `comentario` text NOT NULL,
  `avatar_color` varchar(20) DEFAULT NULL,
  `parent_id` int(11) DEFAULT NULL,
  `es_respuesta_estudiante` tinyint(1) DEFAULT 0,
  `aprobado` tinyint(1) DEFAULT 1,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_trabajo` (`trabajo_id`),
  KEY `idx_parent` (`parent_id`),
  CONSTRAINT `comentarios_visitantes_ibfk_1` FOREIGN KEY (`trabajo_id`) REFERENCES `trabajos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `comentarios_visitantes` DISABLE KEYS */;
/*!40000 ALTER TABLE `comentarios_visitantes` ENABLE KEYS */;
DROP TABLE IF EXISTS `configuracion`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `configuracion` (
  `clave` varchar(64) NOT NULL,
  `valor` text NOT NULL,
  `actualizado_en` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `configuracion` DISABLE KEYS */;
INSERT INTO `configuracion` VALUES ('teacher_code','9876_profe','2026-05-06 01:41:10');
/*!40000 ALTER TABLE `configuracion` ENABLE KEYS */;
DROP TABLE IF EXISTS `configuracion_gamificacion`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `configuracion_gamificacion` (
  `clave` varchar(80) NOT NULL,
  `valor` int(11) NOT NULL DEFAULT 0,
  `descripcion` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `configuracion_gamificacion` DISABLE KEYS */;
INSERT INTO `configuracion_gamificacion` VALUES ('login_diario_monedas',2,'Monedas por login diario'),('login_diario_pts',5,'Puntos por login diario'),('nivel_2_pts',100,'Puntos para nivel 2'),('nivel_3_pts',300,'Puntos para nivel 3'),('nivel_4_pts',600,'Puntos para nivel 4'),('nivel_5_pts',1000,'Puntos para nivel 5'),('nivel_6_pts',1500,'Puntos para nivel 6'),('nivel_7_pts',2500,'Puntos para nivel 7'),('nivel_8_pts',5000,'Puntos para nivel 8'),('publicar_foro_monedas',3,'Monedas por publicar en foro'),('publicar_foro_pts',10,'Puntos por publicar en foro'),('racha_30_dias_monedas',50,'Monedas por racha de 30 dias'),('racha_30_dias_pts',100,'Puntos por racha de 30 dias'),('racha_7_dias_monedas',10,'Monedas por racha de 7 dias'),('racha_7_dias_pts',25,'Puntos por racha de 7 dias'),('responder_visitante_monedas',2,'Monedas por responder a visitante'),('responder_visitante_pts',8,'Puntos por responder a visitante'),('subir_trabajo_monedas',5,'Monedas por subir trabajo'),('subir_trabajo_pts',20,'Puntos por subir trabajo'),('trabajo_5_estrellas_monedas',30,'Bonus monedas por 5 estrellas'),('trabajo_5_estrellas_pts',100,'Bonus por 5 estrellas'),('trabajo_aceptado_monedas',20,'Monedas por trabajo aceptado'),('trabajo_aceptado_pts',50,'Puntos por trabajo aceptado');
/*!40000 ALTER TABLE `configuracion_gamificacion` ENABLE KEYS */;
DROP TABLE IF EXISTS `eventos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `eventos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `profesor_id` int(11) NOT NULL,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `monedas_recompensa` int(11) NOT NULL DEFAULT 10,
  `puntos_recompensa` int(11) NOT NULL DEFAULT 5,
  `fecha_inicio` datetime NOT NULL,
  `fecha_fin` datetime NOT NULL,
  `estado` varchar(20) NOT NULL DEFAULT 'activo',
  `max_participantes` int(11) DEFAULT NULL,
  `archivo_url` varchar(500) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_eventos_profesor` (`profesor_id`),
  KEY `idx_eventos_estado` (`estado`,`fecha_fin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `eventos` DISABLE KEYS */;
/*!40000 ALTER TABLE `eventos` ENABLE KEYS */;
DROP TABLE IF EXISTS `eventos_participantes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `eventos_participantes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `evento_id` int(11) NOT NULL,
  `estudiante_id` int(11) NOT NULL,
  `estado` varchar(20) NOT NULL DEFAULT 'inscrito',
  `comentario_estudiante` text DEFAULT NULL,
  `comentario_profesor` text DEFAULT NULL,
  `archivo_url` varchar(500) DEFAULT NULL,
  `monedas_otorgadas` int(11) NOT NULL DEFAULT 0,
  `puntos_otorgados` int(11) NOT NULL DEFAULT 0,
  `fecha_inscripcion` datetime NOT NULL DEFAULT current_timestamp(),
  `fecha_completado` datetime DEFAULT NULL,
  `fecha_revision` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_evento_estudiante` (`evento_id`,`estudiante_id`),
  KEY `idx_ep_estudiante` (`estudiante_id`),
  KEY `idx_ep_evento` (`evento_id`,`estado`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `eventos_participantes` DISABLE KEYS */;
/*!40000 ALTER TABLE `eventos_participantes` ENABLE KEYS */;
DROP TABLE IF EXISTS `foros`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `foros` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `creado_por` int(11) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `foros` DISABLE KEYS */;
/*!40000 ALTER TABLE `foros` ENABLE KEYS */;
DROP TABLE IF EXISTS `marcos_catalogo`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `marcos_catalogo` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `imagen_url` varchar(500) DEFAULT NULL,
  `costo_monedas` int(11) DEFAULT 0,
  `es_gratis` tinyint(1) DEFAULT 0,
  `activo` tinyint(1) DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `marcos_catalogo` DISABLE KEYS */;
INSERT INTO `marcos_catalogo` VALUES (1,'Basico','/imagenes/marcos/basico.svg',0,1,1),(2,'Bronce','/imagenes/marcos/bronce.svg',50,0,1),(3,'Plata','/imagenes/marcos/plata.svg',150,0,1),(4,'Oro','/imagenes/marcos/oro.svg',400,0,1),(5,'Diamante','/imagenes/marcos/diamante.svg',800,0,1),(6,'Legendario','/imagenes/marcos/legendario.svg',2000,0,1);
/*!40000 ALTER TABLE `marcos_catalogo` ENABLE KEYS */;
DROP TABLE IF EXISTS `marcos_desbloqueados`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `marcos_desbloqueados` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `marco_id` int(11) NOT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_user_marco` (`usuario_id`,`marco_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `marcos_desbloqueados` DISABLE KEYS */;
/*!40000 ALTER TABLE `marcos_desbloqueados` ENABLE KEYS */;
DROP TABLE IF EXISTS `monedas_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `monedas_log` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `tipo` enum('credito','debito') NOT NULL,
  `cantidad` int(11) NOT NULL,
  `concepto` varchar(255) DEFAULT NULL,
  `referencia_id` int(11) DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_usuario` (`usuario_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `monedas_log` DISABLE KEYS */;
/*!40000 ALTER TABLE `monedas_log` ENABLE KEYS */;
DROP TABLE IF EXISTS `notificaciones`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notificaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `tipo` varchar(60) NOT NULL,
  `titulo` varchar(200) DEFAULT NULL,
  `mensaje` text DEFAULT NULL,
  `datos` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`datos`)),
  `referencia_id` int(11) DEFAULT NULL,
  `leida` tinyint(1) DEFAULT 0,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_usuario` (`usuario_id`,`leida`),
  CONSTRAINT `notificaciones_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `notificaciones` DISABLE KEYS */;
/*!40000 ALTER TABLE `notificaciones` ENABLE KEYS */;
DROP TABLE IF EXISTS `password_resets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `password_resets` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `codigo` varchar(10) NOT NULL,
  `token` varchar(120) DEFAULT NULL,
  `expira_en` datetime NOT NULL,
  `usado` tinyint(1) DEFAULT 0,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_token` (`token`),
  CONSTRAINT `password_resets_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `password_resets` DISABLE KEYS */;
INSERT INTO `password_resets` VALUES (1,4,'880158','09ff2cb0e6001d101696f55b6d793e12605aa932e9876b02','2026-05-04 19:12:51',1,'2026-05-04 18:42:51'),(2,4,'322845','3e57fcc7123cbe08c97787f0be71bfd9bf0315794e83a13b','2026-05-04 19:14:26',1,'2026-05-04 18:44:26'),(3,3,'992612','af29933f9ff65ad3d8a7894e83569321959a9b508660a942','2026-05-04 19:15:44',1,'2026-05-04 18:45:44'),(4,4,'789805','f00d35a15915cb3cc8e403d3ecce012c7872b6aa14de5c00','2026-05-04 19:53:30',1,'2026-05-04 19:23:30'),(5,3,'360807','f2a464d23276c5b788a8e0f7aba44c9abf95c8fd15db11e3','2026-05-04 19:58:10',1,'2026-05-04 19:28:10'),(6,4,'249159','f83f07505e835562d3d753445a35923eaf5fbbbbf898d57a','2026-05-04 20:29:16',0,'2026-05-04 19:59:16');
/*!40000 ALTER TABLE `password_resets` ENABLE KEYS */;
DROP TABLE IF EXISTS `producciones_cientificas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `producciones_cientificas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `imagen_url` varchar(500) DEFAULT NULL,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `producciones_cientificas` DISABLE KEYS */;
/*!40000 ALTER TABLE `producciones_cientificas` ENABLE KEYS */;
DROP TABLE IF EXISTS `publicaciones_foro`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `publicaciones_foro` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `foro_id` int(11) NOT NULL,
  `autor_id` int(11) NOT NULL,
  `parent_id` int(11) DEFAULT NULL,
  `titulo` varchar(200) DEFAULT NULL,
  `contenido` text NOT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_foro` (`foro_id`),
  KEY `idx_parent` (`parent_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `publicaciones_foro` DISABLE KEYS */;
/*!40000 ALTER TABLE `publicaciones_foro` ENABLE KEYS */;
DROP TABLE IF EXISTS `puntos_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `puntos_log` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `accion` varchar(80) NOT NULL,
  `puntos` int(11) NOT NULL,
  `detalle` varchar(255) DEFAULT NULL,
  `referencia_id` int(11) DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_usuario` (`usuario_id`),
  KEY `idx_accion` (`accion`),
  KEY `idx_creado` (`creado_en`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `puntos_log` DISABLE KEYS */;
/*!40000 ALTER TABLE `puntos_log` ENABLE KEYS */;
DROP TABLE IF EXISTS `ranking_estudiantes`;
/*!50001 DROP VIEW IF EXISTS `ranking_estudiantes`*/;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE VIEW `ranking_estudiantes` AS SELECT
 1 AS `id`,
  1 AS `nombre_completo`,
  1 AS `puntos_total`,
  1 AS `monedas_total`,
  1 AS `nivel`,
  1 AS `racha_dias`,
  1 AS `avatar_id`,
  1 AS `marco_id`,
  1 AS `colegio_id`,
  1 AS `colegio`,
  1 AS `posicion_global`,
  1 AS `posicion_colegio`,
  1 AS `trabajos_aceptados` */;
SET character_set_client = @saved_cs_client;
DROP TABLE IF EXISTS `recompensas_canjeadas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recompensas_canjeadas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `estudiante_id` int(11) NOT NULL,
  `recompensa_id` int(11) NOT NULL,
  `puntos_gastados` int(11) DEFAULT 0,
  `monedas_gastadas` int(11) DEFAULT 0,
  `estado` enum('pendiente','aprobado','rechazado','entregado') DEFAULT 'pendiente',
  `nota_profesor` text DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  `gestionado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_estudiante` (`estudiante_id`),
  KEY `idx_recompensa` (`recompensa_id`),
  KEY `idx_estado` (`estado`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `recompensas_canjeadas` DISABLE KEYS */;
/*!40000 ALTER TABLE `recompensas_canjeadas` ENABLE KEYS */;
DROP TABLE IF EXISTS `recompensas_catalogo`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recompensas_catalogo` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(150) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `tipo` varchar(40) DEFAULT 'academica',
  `costo_puntos` int(11) NOT NULL DEFAULT 0,
  `costo_monedas` int(11) NOT NULL DEFAULT 0,
  `icono` varchar(20) DEFAULT NULL,
  `color` varchar(20) DEFAULT '#C9A227',
  `stock` int(11) DEFAULT -1,
  `activo` tinyint(1) DEFAULT 1,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `recompensas_catalogo` DISABLE KEYS */;
INSERT INTO `recompensas_catalogo` VALUES (1,'Hora libre','Una hora libre en clase para descansar, leer o repasar a tu gusto.','academica',150,50,'⏰','#3498db',-1,1,NULL,'2026-05-04 16:06:43'),(2,'Tema libre en una actividad','Elige tú el tema de tu próximo trabajo o exposición.','academica',100,30,'📝','#9b59b6',-1,1,NULL,'2026-05-04 16:06:43'),(3,'Ver una película en clase','Voto para que el grupo vea una película relacionada con el tema que estamos viendo.','academica',200,80,'🎬','#e67e22',-1,1,NULL,'2026-05-04 16:06:43'),(4,'Insignia: Estudiante Destacado','Reconocimiento visible en tu perfil y en el ranking de la plataforma.','academica',80,50,'🏆','#C9A227',-1,1,NULL,'2026-05-04 16:06:43'),(5,'Ticket para una película (tema libre)','Canjeable por una salida o sesión de cine en clase con película de tema libre.','academica',120,40,'🎟️','#1abc9c',-1,1,NULL,'2026-05-04 16:06:43'),(6,'Ver un partido de la Selección Colombia','El grupo ve un partido de la Selección Colombia en clase (cuando aplique).','academica',250,100,'⚽','#f1c40f',-1,1,NULL,'2026-05-04 16:06:43'),(7,'Salvar evaluación final','Te exime de presentar una evaluación final (una sola vez por periodo).','academica',500,200,'🛡️','#c0392b',-1,1,NULL,'2026-05-04 16:06:43'),(8,'+5 puntos en una evaluación','Suma 5 puntos extra a la nota de una evaluación que tú elijas.','academica',200,80,'➕','#27ae60',-1,1,NULL,'2026-05-04 16:06:43'),(9,'Salvarme de una tarea','Te eximes de entregar una tarea (no aplica a evaluaciones ni proyectos finales).','academica',150,60,'🦸','#8e44ad',-1,1,NULL,'2026-05-04 16:06:43'),(10,'Mejora general (sube un nivel en una nota)','Sube un nivel (de 1 letra/valor) en una nota a tu elección.','academica',180,70,'📈','#2980b9',-1,1,NULL,'2026-05-04 16:06:43');
/*!40000 ALTER TABLE `recompensas_catalogo` ENABLE KEYS */;
DROP TABLE IF EXISTS `trabajos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `trabajos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `categoria` varchar(80) DEFAULT NULL,
  `archivo_url` varchar(500) DEFAULT NULL,
  `estudiante_id` int(11) NOT NULL,
  `colegio_id` int(11) DEFAULT NULL,
  `estado` enum('pendiente','aceptado','rechazado') NOT NULL DEFAULT 'pendiente',
  `comentario_prof` text DEFAULT NULL,
  `estrellas` tinyint(4) DEFAULT 0,
  `revisado_por` int(11) DEFAULT NULL,
  `revisado_en` datetime DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_estudiante` (`estudiante_id`),
  KEY `idx_estado` (`estado`),
  KEY `idx_colegio` (`colegio_id`),
  CONSTRAINT `trabajos_ibfk_1` FOREIGN KEY (`estudiante_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `trabajos_ibfk_2` FOREIGN KEY (`colegio_id`) REFERENCES `colegios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `trabajos` DISABLE KEYS */;
/*!40000 ALTER TABLE `trabajos` ENABLE KEYS */;
DROP TABLE IF EXISTS `usuarios`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `usuarios` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `apellido` varchar(100) DEFAULT NULL,
  `telefono` varchar(20) DEFAULT NULL,
  `contrasena_hash` varchar(255) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `rol` enum('estudiante','profesor') NOT NULL DEFAULT 'estudiante',
  `colegio_id` int(11) DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 0,
  `estado` enum('pendiente','aceptado','rechazado') DEFAULT 'pendiente',
  `puntos_total` int(11) NOT NULL DEFAULT 0,
  `monedas_total` int(11) NOT NULL DEFAULT 0,
  `nivel` int(11) NOT NULL DEFAULT 1,
  `racha_dias` int(11) NOT NULL DEFAULT 0,
  `ultimo_acceso` datetime DEFAULT NULL,
  `avatar_id` int(11) DEFAULT NULL,
  `marco_id` int(11) DEFAULT NULL,
  `creado_en` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_telefono_rol` (`telefono`,`rol`),
  KEY `idx_rol` (`rol`),
  KEY `idx_colegio` (`colegio_id`),
  KEY `idx_activo` (`activo`),
  CONSTRAINT `usuarios_ibfk_1` FOREIGN KEY (`colegio_id`) REFERENCES `colegios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

/*!40000 ALTER TABLE `usuarios` DISABLE KEYS */;
INSERT INTO `usuarios` VALUES (3,'juan sebastian','montaña','1057570106','$2b$12$7.lNXLJaLwE47MUzgUlFP.FG0PhKf0RYDlIdTQaw604urbWQIAGy.','juanguti2004montana@gmail.com','profesor',NULL,1,'aceptado',0,0,1,0,NULL,NULL,NULL,'2026-05-04 16:59:59'),(4,'daniel','gonazales','3107578682','$2b$12$IlryxSODoLDCioRFJr9oFuESyqhQVTokZF9.sUOarYQIjfv9LwQ1W','iaclaude39@gmail.com','estudiante',2,1,'aceptado',0,0,1,1,'2026-05-05 00:00:00',1,NULL,'2026-05-04 18:41:41');
/*!40000 ALTER TABLE `usuarios` ENABLE KEYS */;
/*!50001 DROP VIEW IF EXISTS `ranking_estudiantes`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_general_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `ranking_estudiantes` AS select `u`.`id` AS `id`,concat(`u`.`nombre`,' ',coalesce(`u`.`apellido`,'')) AS `nombre_completo`,`u`.`puntos_total` AS `puntos_total`,`u`.`monedas_total` AS `monedas_total`,`u`.`nivel` AS `nivel`,`u`.`racha_dias` AS `racha_dias`,`u`.`avatar_id` AS `avatar_id`,`u`.`marco_id` AS `marco_id`,`u`.`colegio_id` AS `colegio_id`,`c`.`nombre` AS `colegio`,rank() over ( order by `u`.`puntos_total` desc) AS `posicion_global`,rank() over ( partition by `u`.`colegio_id` order by `u`.`puntos_total` desc) AS `posicion_colegio`,(select count(0) from `trabajos` `t` where `t`.`estudiante_id` = `u`.`id` and `t`.`estado` = 'aceptado') AS `trabajos_aceptados` from (`usuarios` `u` left join `colegios` `c` on(`u`.`colegio_id` = `c`.`id`)) where `u`.`rol` = 'estudiante' and `u`.`activo` = 1 */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

