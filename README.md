# HomebrewCloud
 HomebrewDIY derivative for AWS Lightsail Cloud Instances.

## Instance Setup

### Prerequisites
* Create an AWS account
* Setup AWS account users
* Create a Lightsail Instance
  * Select a region
  * Linux distro
  * Node app (may be inclued with Linux distro or independent blueprint)

#### Lightsail Customization
Additional customization may be needed as desired, such as setting your timezone. Here are my customization steps for the NodeJS blueprint running Debian 12.

1. Setup Putty on my local machine. Use PUTTYgen to convert create a private/public key pair; save as ppk and pub files. Add the pub key file to /home/\<user>/.ssh/authorized_keys as a single line. Once Putty successfully connects using the ppk file for SSH auth credentials, remove the Default Lightsail key from authorized_keys.
2. Change the root passwd: sudo passwd root
3. Change the hostname: sudo hostnamectl set-hostname \<name>
4. Change the timezone: sudo timezonectrl set-timezone America/ Denver
5. Create simple link: sudo ln -s /usr/local/bin /u
6. Create my preferred command alisaes in ~/.bash_aliases.
   Copy the file to /root and add . /root/bash_aliases to /root/.bashrc and chmod to 755 (include the period-space prefix).
7. Upload my personal scripts to /u using sftp.
8. Setup .tmux.conf and .tmux.init (See [Scripts](https://github.com/CanyonCasa/scripts) for more info.) Then install my=tmux.service in /etc/systemd/system. Make sure /usr/local/bin/tmuxuser is defined.
9. Run sudo apt update and sudo apt upgrade and install any other packages needed for the service such as wireguard, coredns, ...
10. Install HomebrewCloud files using the defined directory structure under assumed /home/\<user>/cloud
11. Install node dependencies under cloud/bin; npm install (which installs the packages in package.json and their dependencies) May need to install some global packages as well such as: npm install -g suppervisor
12. Install nftables: sudo apt install nftables and define nftables.conf to forward ports 80 and 443 to non-root ports.
    NOTE: Forward IPv6 traffic as well for dual stack operation, especially if redirecting authorization traffic. 
13. Copy or create HomebrewCloud config file in restricted folder.
14. Once an http server is running and accessible perform the following procedure:<br>
    NOTE: Alternately, certificates can be sync'ed from another server using the certsync script, scp, or rsync with a systemd service and timer.
  <ol type="a">
  <li>Run sudo apt install snap if needed. (May not be best option on Debian and may be installed on Ubuntu.)</li>
  <li>Configure certbot and run to generate the site certificate from Let's Encrypt.</li>
  <li>Define /etc/letsencrypt/renewal-hooks/deploy/copy-to-server

```bash
rsync -aL --chown=<admin>:<admin> ../../live/<domain>/ /home/admin/cloud/restricted/<domain>
```
  where \<admin> is the node user (in Debian) and \<domain> is the full top level domain such as example.com. This copies the certificate files with the corret ownership to the server whenever updated by the daemon. Note the server watches for certificate file changes and automatically reloads them.</li>
  </ol>

15. Patch the kernel as necessary
16. If running a local coredns server (with wireguard VPN), be sure to add a UDP rule on the Lightsail instance for the wireguard port.

### SSH Via browser
From the Lightsail instance in the management console click the _'prompt >_ icon'_ to open a connection window in a browser window directly to the instance.

## SSH Via Putty
From the Lightsail instance in the management console click the _'vertical ... icon'_  to open the instance management window.

Note the CONNECT TO public IP address. This is the host to which Putty will connect. Enter into the Putty configuration. **Note: IPv4 address may change if not a static IP while IPv6 is instance specific but may require a AAAA record be added to the nameserver for the domain.**

Scroll to the bottom and click the _'Download default key'_. Save the file to a **secure** location. Use PuttyGen to convert the _.pem_ file to a _.ppk_ file. Load the file then Save as Private Key.

Enter the file location into Putty settings under _Connections | SSH | Auth | Private key file for authentication_.

Under _Connections | Data | Auto-login username_ enter _admin_ (or whatever the user is for the distro).

Set any other desired settings such as window colors, fonts, etc. then save settings.

Open to create a connection.

## Putting Homebrew in the Cloud
The Lightsail Linux/NodeJS blueprint defaults to running the Apache web server at the standard http (80) and https (443) ports.

**NOTE: This is no longer the case with the (non-bitnami) NodeJS blueprint, but the info is retained here for possible use with other blueprints.**

You have at least 4 ways to run the HomebrewCloud code in the AWS Lightsail cloud environemnt. Basic setup for each requires dealing with this default Apache setup in one way or another. Each method has pros and cons as outlined in the descriptions below.

## METHOD 1: Use Apache as a Proxy
In this setup you configure Apache to proxy requests sent to the standard ports onto the NodeJS app configured ports.

Pros/Cons
* Apache dependency
* Minimal impact/changes to default setup
* Automatic certificate handling
* Multiple NodeJS endpoints with more involved/complex virtual hosts setup.

### How To
For this method you configure Apache to proxy requests to the localhost:port defined for the NodeJS app. Create the _/opt/bitnami/apache/conf/vhosts/app-https-vhost.conf_ file with the following contents...

    <VirtualHost _default_:443>
    ServerName YOUR_SERVER_NAME
    SSLEngine on
    SSLCertificateFile "/opt/bitnami/apache/conf/bitnami/certs/server.crt"
    SSLCertificateKeyFile "/opt/bitnami/apache/conf/bitnami/certs/server.key"
    RequestHeader set X-Forwarded-Port "443"
    RequestHeader set X-Forwarded-Proto "https"
    ProxyPass / http://localhost:PORT/
    ProxyPassReverse / http://localhost:PORT/
    </VirtualHost>

Be sure to change YOUR_SERVER_NAME and PORT to those of your app. NOTE: location may differ with different distros.

**Note, that when later setting up a site certificate, the script will make other changes to this file needed for certificate requests and renewal.**

After defining your domain/hosts and ensuring proper DNS setup, run the following command:

    sudo /opt/bitnami/bncert-tool

This will create a Let's Encrypt certificate, setup automatic renewal, and redirect http requests to https.

## METHOD 2: Reassign Default Apache Ports
In this setup you configure Apache to use alternate ports so the NodeJS app can use the standard ports.

Pros/Cons
* Apache dependency
* Minimal impact/changes to default setup
* Certificate handling?
* NodeJS app run as root or IP tables configured to forward privileged ports to non-privileged ports. (Note: by design the Homebrew apps all assume non-root operation for a smaller security ris.)

### How To
Apache uses the default web hosting ports, which you will want to reassign so user can access your app using the defaults ports, 80 and 443.

Edit the _/opt/bitnami/apache2/conf/httpd.conf_ file and change the line 

    Listen 80

to the lines 

    #Listen 80
    Listen 8080

Where port 8080 (or other port of your choice) is the new Apache port. Save and exit.

Then edit the _/opt/bitnami/apache2/conf/bitnami/bitnami.conf_ file and change the line 

    <VirtualHost _default_:80>

to 

    <VirtualHost _default_:8080>

Where the port number matches the value set above in the _httpd.conf_ file.   

Then restart apache using the bitnami control script

    sudo /opt/bitnami/ctlscript.sh restart apache

Then open the firewall for the specific port... Open the Lightsail management console for the instance and click Networking. Scroll down to IPv4 Firewall and add a rule for port 8080 (or port of choice defined above).

#################################

**TBD: Then same must be done for port 443.**

#################################

Ports 80 and 443 are then available for the Homebrew app use. Note, Linux considered ports below 1024 as privileged requiring root permissions. The iptables command can be used (as described elsewhere in Homebrew documentation) to map the privileged ports to non-privileged ports.

## METHOD 3: Bypass Apache 
In this setup you disable the Apache server altogether and use the HomebrewDIY code to proxy to one or more backend NodeJS apps.

Pros/Cons
* No Apache dependency
* Greater changes to the default setup
* Certificate handling?
* NodeJS app run as root or IP tables configured to forward privileged ports to non-privileged ports. (Note: by design the Homebrew apps all assume non-root operation.)
* Multiple NodeJS apps or services run from a single IP address.

### How To
To disable Apache, first stop the server by running

    sudo /opt/bitnami/ctlscript.sh stop

Then disable the service from running again at startup

    sudo systemctl disable apache

This totally disables Apache. In this case you will need a fully featured NodeJS app such as HomebrewCloud clouds.js to manage everything.

### Certificate Management 
To manage the site certificate setup a systemd service, perform the following as root or using sudo...

    cd /etc/systemd/system
    nano my-certbot-check.timer

    insert the following lines and save...
        [Unit]
        Description=Timer for Certbot renewal check

        [Timer]
        OnCalendar=Sun *-*-* 09:50:00
        RandomizedDelaySec=60
        Unit=mycertbot-check.service

        [Install]
        WantedBy=multi-user.target

    nano my-certbot-check.service

    insert the folloing lines (note paths may be different)...
        [Unit]
        Description=SystemD certbot renewal service

        [Service]
        ExecStart=/opt/bitnami/node/bin/node /usr/local/bin/certbot.js check

        [Install]
        WantedBy=multi-user.target

For certbot.js script see [certbot.js](https://github.com/CanyonCasa/scripts/blob/main/certbot.js)

### IP Tables Setup
To configure the IP tables...

    **TBD**

## METHOD 4: Use Alternate Ports 
In this setup you leave the default Apache server setup and run the NodeJS at alternate ports such as the common 8080. While this method is not user friendly (since external users must include the port number in the request URL, it does offer a simple setup for internal API operations.

Pros/Cons
* No Apache dependency
* No changes to the default setup
* Certificate handling?
* NodeJS app runs on alternate ports, which must be specified in http/s requests.
* Multiple NodeJS apps or services run from a single IP address.
* Requires opening additional ports, which creates a large security cross-section.

## How To
This method requires no changes to Apache. Instead simply install your NodeJS app on port(s) of choice. Access it with http://SERVER-IP:PORT.

Then open the firewall for the specific port... Open the Lightsail management console for the instance and click Networking. Scroll down to IPv4 Firewall and add a rule for port 8080 (or port of choice defined above).


#################################

#################################

## Sample (Default) NodeJS App
Install your NodeJS app or a temporary one. Install the  default sample as follows.

    sudo mkdir /opt/bitnami/projects
    sudo chown $USER /opt/bitnami/projects
    cd /opt/bitnami/projects
    express --view pug sample
    cd sample
    npm install

Start this app with

    DEBUG=sample:* ./bin/www

Access it with http://SERVER-IP:3000/ via a SSH tunnel




