<?php
// /erp/ itself has no page: start at the login.
header('Location: auth/', true, 302);
exit;
