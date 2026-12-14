<?php
// Opening the site shows the ERP login first; after login each user goes to their own system.
header('Location: erp/auth/', true, 302);
exit;
