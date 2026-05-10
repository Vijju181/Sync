// // index.js
const { Client, GatewayIntentBits, ActivityType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } = require('discord.js');

const {
  createCanvas,
  loadImage
} = require('canvas');



const { Riffy } = require('riffy');


const config = require('./config.js');
const express = require('express');
require('dotenv').config();

// Function to start Express server
function startExpressServer() {
  if (config.express.enabled) {
    const app = express();

    app.get('/', (req, res) => {
      res.json({
        status: 'online',
        bot: client.user ? client.user.tag : 'Starting...',
        servers: client.guilds.cache ? client.guilds.cache.size : 0,
        uptime: process.uptime(),
        lavalink: isLavalinkConnected ? 'connected' : 'disconnected'
      });
    });

    app.get('/stats', (req, res) => {
      res.json({
        guilds: client.guilds.cache ? client.guilds.cache.size : 0,
        users: client.guilds.cache ? client.guilds.cache.reduce((acc, guild) => acc + guild.memberCount, 0) : 0,
        players: riffy.players ? riffy.players.size : 0,
        uptime: process.uptime(),
        memory: process.memoryUsage().heapUsed / 1024 / 1024,
        ping: client.ws ? client.ws.ping : 0,
        lavalink: isLavalinkConnected
      });
    });

    app.listen(config.express.port, '0.0.0.0', () => {
      console.log(`🌐 Express server running on port ${config.express.port}`);
    });
  }
}

// Start Express server before bot
startExpressServer();

const intents = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildMessages
];

if (config.enablePrefix) {
  intents.push(GatewayIntentBits.MessageContent);
}

const client = new Client({ intents });

let isLavalinkConnected = false;

const riffy = new Riffy(client, config.lavalink.nodes, {
  send: (payload) => {
    const guild = client.guilds.cache.get(payload.d.guild_id);
    if (guild) guild.shard.send(payload);
  },
  defaultSearchPlatform: "ytmsearch",
  restVersion: "v4"
});

// Fix Riffy Node initialization error by overriding the broken defineProperty call
// This is a workaround for the riffy package bug mentioned in the error
const { Node } = require('riffy/build/structures/Node');
const originalDefineProperty = Object.defineProperty;
Object.defineProperty = function(obj, prop, descriptor) {
    if (obj instanceof Node && (prop === 'host' || prop === 'port' || prop === 'password' || prop === 'secure' || prop === 'identifier')) {
        return originalDefineProperty(obj, prop, {
            value: descriptor.value,
            writable: true,
            enumerable: true,
            configurable: true
        });
    }
    try {
        return originalDefineProperty(obj, prop, descriptor);
    } catch (e) {
        // If it fails with the specific error, try a fallback
        if (e instanceof TypeError && e.message.includes('Invalid property descriptor')) {
            return originalDefineProperty(obj, prop, {
                value: descriptor.value,
                writable: true,
                enumerable: true,
                configurable: true
            });
        }
        throw e;
    }
};


// Better Now Playing Message
function createNowPlayingEmbed(track, requester) {
  return new EmbedBuilder()
    .setTitle('🎵 Now Playing')
    .setDescription(`**${track.info.title}**`)
    .addFields(
      { name: '⏱ Duration', value: track.info.length ? new Date(track.info.length).toISOString().slice(11,19) : 'Live', inline: true },
      { name: '👤 Requested By', value: `<@${requester}>`, inline: true }
    )
    .setThumbnail(track.info.thumbnail || null)
    .setColor('#ff0000');
}

const queue247 = new Set();

client.on('ready', async () => {
  console.log(`${config.emojis.success} Logged in as ${client.user.tag}`);
  console.log(`🔧 Current Prefix: ${config.prefix}`);

  try {
    riffy.init(client.user.id);
  } catch (error) {
    console.error(`${config.emojis.error} Failed to initialize Riffy:`, error);
  }

  const activityTypes = {
    'PLAYING': ActivityType.Playing,
    'LISTENING': ActivityType.Listening,
    'WATCHING': ActivityType.Watching,
    'STREAMING': ActivityType.Streaming,
    'COMPETING': ActivityType.Competing
  };

  const activityType = activityTypes[config.activity.type] || ActivityType.Listening;
  client.user.setActivity(config.activity.name, { type: activityType });
  console.log(`${config.emojis.success} Activity set: ${config.activity.type} ${config.activity.name}`);

  const commands = [
    { name: 'play', description: 'Play a song', options: [{ name: 'query', description: 'Song name or URL', type: 3, required: true }] },
    { name: 'pause', description: 'Pause the current song' },
    { name: 'resume', description: 'Resume the paused song' },
    { name: 'skip', description: 'Skip the current song' },
    { name: 'stop', description: 'Stop the player and clear queue' },
    { name: 'volume', description: 'Set volume', options: [{ name: 'level', description: 'Volume level (1-100)', type: 4, required: true, min_value: 1, max_value: 100 }] },
    { name: 'queue', description: 'Show the current queue' },
    { name: 'nowplaying', description: 'Show currently playing song' },
    { name: 'shuffle', description: 'Shuffle the queue' },
    { name: 'loop', description: 'Toggle loop mode', options: [{ name: 'mode', description: 'Loop mode', type: 3, required: true, choices: [{ name: 'Off', value: 'none' }, { name: 'Track', value: 'track' }, { name: 'Queue', value: 'queue' }] }] },
    { name: 'remove', description: 'Remove a song from queue', options: [{ name: 'position', description: 'Position in queue', type: 4, required: true, min_value: 1 }] },
    { name: 'move', description: 'Move a song in queue', options: [{ name: 'from', description: 'From position', type: 4, required: true, min_value: 1 }, { name: 'to', description: 'To position', type: 4, required: true, min_value: 1 }] },
    { name: 'clearqueue', description: 'Clear the queue' },
    { name: '247', description: 'Toggle 24/7 mode' },
    { name: 'stats', description: 'Show bot statistics' },
    { name: 'ping', description: 'Show bot latency' },
    { name: 'invite', description: 'Get bot invite link' },
    { name: 'support', description: 'Get support server link' },
    { name: 'help', description: 'Show all commands' }
  ];

  await client.application.commands.set(commands);
  console.log(`${config.emojis.success} Slash commands registered globally`);
});

client.on('raw', (d) => riffy.updateVoiceState(d));

// Reply when bot is mentioned
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  if (
    message.content === `<@${client.user.id}>` ||
    message.content === `<@!${client.user.id}>`
  ) {
    return message.reply({
      content: `• My prefix for this server is : ${config.prefix} or ${client.user}`
    });
  }
});


riffy.on('nodeConnect', (node) => {
  console.log(`${config.emojis.success} Node ${node.name} connected`);
  isLavalinkConnected = true;
});

riffy.on('nodeError', (node, error) => {
  console.error(`${config.emojis.error} Node ${node.name} error:`, error);
  isLavalinkConnected = false;
});

riffy.on('nodeDisconnect', (node) => {
  console.log(`${config.emojis.error} Node ${node.name} disconnected`);
  isLavalinkConnected = false;
});

const nowPlayingMessages = new Map();

function formatTime(ms) {
  const seconds = Math.floor((ms / 1000) % 60);
  const minutes = Math.floor((ms / (1000 * 60)) % 60);
  const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

 async function createPlayerImage(player, track) {

  const info = track.info;

  const canvas = createCanvas(1280, 450);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#11131a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1e1f2b';
  ctx.beginPath();
  ctx.roundRect(20, 20, 1240, 410, 30);
  ctx.fill();

  ctx.fillStyle = '#7c3aed';
  ctx.fillRect(20, 20, 10, 410);

  let thumb = info.artworkUrl || info.thumbnail || 'https://i.imgur.com/QYJfXQv.png';

  try {
    const image = await loadImage(thumb);
    ctx.drawImage(image, 930, 70, 250, 250);
  } catch (e) {
    console.log('Thumbnail load failed');
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px Sans';
  ctx.fillText('Now Playing', 120, 90);

  ctx.fillStyle = '#4f8cff';
  ctx.font = '36px Sans';
  const title = (info.title || 'Unknown Song').substring(0, 45);
  ctx.fillText(title, 120, 170);

  ctx.fillStyle = '#ffffff';
  ctx.font = '30px Sans';
  ctx.fillText(`Duration: ${formatTime(info.length || 0)}`, 120, 260);

  ctx.fillStyle = '#c084fc';
  ctx.font = '28px Sans';
  ctx.fillText(`Requested By: ${info.requester || 'Unknown User'}`, 120, 330);

  return canvas.toBuffer('image/png');
}


function createSimpleEmbed(title, description) {
 return new EmbedBuilder().setColor('#00d5d5').setTitle(title).setDescription(description);
}

function createSimpleContainerNoButtons(title, description){ return createSimpleEmbed(title, description); }

function createQueueContainer() { return createSimpleEmbed("Info","Working"); }

function createStatsContainer() { return createSimpleEmbed("Info","Working"); }

function createHelpContainer() { return createSimpleEmbed("Info","Working"); }

riffy.on('trackStart', async (player, track) => {

  const channel = client.channels.cache.get(player.textChannel);

  if (!channel) return;

  const buffer = await createPlayerImage(player, track);

  const attachment = new AttachmentBuilder(buffer, {
    name: 'player.png',
  });

  const buttons = new ActionRowBuilder().addComponents(

    new ButtonBuilder()
      .setCustomId('pause')
      .setLabel('Pause')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('skip')
      .setLabel('Skip')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('shuffle')
      .setLabel('Shuffle')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('stop')
      .setLabel('Stop')
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId('like')
      .setLabel('Like')
      .setStyle(ButtonStyle.Success)
  );

  const msg = await channel.send({
    embeds: [
      new EmbedBuilder()
        .setColor('#11131a')
        .setImage('attachment://player.png')
    ],
    files: [attachment],
    components: [buttons],
  });

  nowPlayingMessages.set(player.guildId, msg);
});

riffy.on('queueEnd', async (player) => {
  const channel = client.channels.cache.get(player.textChannel);

  const msg = nowPlayingMessages.get(player.guildId);
  if (msg && player.current) {
    try {
      const disabledContainer = createNowPlayingContainer(player, player.current, true);
      await msg.edit({ components: [disabledContainer],  });
    } catch (error) {
      console.error('Failed to disable buttons:', error);
    }
    nowPlayingMessages.delete(player.guildId);
  }

  if (queue247.has(player.guildId)) {
    if (channel) {
      const container = createSimpleContainerNoButtons('24/7 Mode', 'Queue ended but staying in 24/7 mode', config.emojis.info);
      await channel.send({ components: [container],  });
    }
    return;
  }

  if (channel) {
    const container = createSimpleContainerNoButtons('Queue Ended', 'Queue ended, leaving voice channel', config.emojis.success);
    await channel.send({ components: [container],  });
  }

  player.destroy();
});

client.on('interactionCreate', async (interaction) => {
  if (interaction.isButton()) {
    try {
      await interaction.deferUpdate();
    } catch (e) {
      console.log('Interaction already acknowledged');
    }

    const player = riffy.players.get(interaction.guildId);

    if (!player) {
      return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
    }

    const member = interaction.member;
    if (!member.voice.channel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in a voice channel`, ephemeral: true });
    }

    if (member.voice.channel.id !== player.voiceChannel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
    }

    switch (interaction.customId) {
      case 'pause':
      case 'resume': {
        const message = nowPlayingMessages.get(player.guildId);
        const shouldPause = interaction.customId === 'pause';
        await player.pause(shouldPause);

        if (message && player.current) {
          const updatedContainer = createNowPlayingContainer(player, player.current);
          await message.edit({ components: [updatedContainer],  }).catch(() => {});
        }

        await interaction.reply({ 
          content: shouldPause ? `${config.emojis.pause} Paused` : `${config.emojis.play} Resumed`, 
          ephemeral: true 
        });
        break;
      }

      case 'skip': {
        player.stop();
        const disabledContainer = createNowPlayingContainer(player, player.current, true);
        await interaction.message.edit({ components: [disabledContainer],  });
        await interaction.reply({ content: `${config.emojis.skip} Skipped`, ephemeral: true });
        break;
      }

      case 'stop': {
        const disabledContainer = createNowPlayingContainer(player, player.current, true);
        await interaction.message.edit({ components: [disabledContainer],  });
        player.destroy();
        await interaction.reply({ content: `${config.emojis.stop} Stopped`, ephemeral: true });
        break;
      }

      case 'shuffle': {
        if (player.queue.length === 0) {
          return interaction.reply({ content: `${config.emojis.error} Queue is empty`, ephemeral: true });
        }
        player.queue.shuffle();
        await interaction.reply({ content: `${config.emojis.shuffle} Shuffled queue`, ephemeral: true });
        break;
      }

      case 'loop': {
        const modes = ['none', 'track', 'queue'];
        const currentMode = player.loop || 'none';
        const nextMode = modes[(modes.indexOf(currentMode) + 1) % modes.length];
        player.setLoop(nextMode);
        const loopLabel = nextMode === 'none' ? 'off' : nextMode;

        const loopMsg = nowPlayingMessages.get(player.guildId);
        if (loopMsg && player.current) {
          const updatedContainer = createNowPlayingContainer(player, player.current);
          await loopMsg.edit({ components: [updatedContainer],  }).catch(() => {});
        }

        await interaction.reply({ content: `${config.emojis.loop} Loop set to: ${loopLabel}`, ephemeral: true });
        break;
      }

      case 'queue': {
        const queueContainer = createQueueContainer(player, interaction.guild, interaction.user);
        await interaction.reply({ components: [queueContainer], flags: MessageFlags.IsComponentsV2, ephemeral: true });
        break;
      }
    }
  }

  if (!interaction.isChatInputCommand()) return;

  const { commandName, options, member, guild, channel } = interaction;

  if (commandName === 'play') {
    const query = options.getString('query');

    if (!member.voice.channel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in a voice channel`, ephemeral: true });
    }

    if (!isLavalinkConnected) {
      return interaction.reply({ content: `${config.emojis.error} Lavalink is not connected. Music commands are unavailable.`, ephemeral: true });
    }

    await interaction.deferReply();

    try {
      let player = riffy.players.get(guild.id);

      if (!player) {
        player = riffy.createConnection({
          guildId: guild.id,
          voiceChannel: member.voice.channel.id,
          textChannel: channel.id,
          deaf: true
        });
      }

      const resolve = await riffy.resolve({ query, requester: member.user.id });

      if (!resolve || !resolve.tracks.length) {
        return interaction.editReply({ content: `${config.emojis.error} No results found` });
      }

      if (resolve.loadType === 'playlist') {
        for (const track of resolve.tracks) {
          track.info.requester = member.user.id;
          player.queue.add(track);
        }

        const container = createSimpleContainerNoButtons(
          'Playlist Added',
          `Added playlist **${resolve.playlistInfo.name}** (${resolve.tracks.length} tracks)`,
          config.emojis.success
        );

        await interaction.editReply({ components: [container],  });
      } else if (resolve.loadType === 'search' || resolve.loadType === 'track') {
        const track = resolve.tracks[0];
        track.info.requester = member.user.id;
        player.queue.add(track);

        const container = createSimpleContainerNoButtons(
          'Added to Queue',
          `[${track.info.title}](${track.info.uri})`,
          config.emojis.success
        );

        await interaction.editReply({ components: [container],  });
      } else {
        return interaction.editReply({ content: `${config.emojis.error} No results found` });
      }

      if (!player.playing && !player.paused) player.play();

        const nowPlayingEmbed = createNowPlayingEmbed(resolve.tracks[0], member.user.id);
        await channel.send({ embeds: [nowPlayingEmbed] }).catch(() => {});
    } catch (error) {
      console.error('Play command error:', error);
      await interaction.editReply({ content: `${config.emojis.error} An error occurred while playing the song` });
    }
  }

  if (commandName === 'pause') {
    const player = riffy.players.get(guild.id);
    if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
    if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
    }

    player.pause(true);
    const container = createSimpleContainer('Paused', 'Playback paused', config.emojis.pause);
    await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
  }

  if (commandName === 'resume') {
    const player = riffy.players.get(guild.id);
    if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
    if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
    }

    player.pause(false);
    const container = createSimpleContainer('Resumed', 'Playback resumed', config.emojis.play);
    await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
  }

  if (commandName === 'skip') {
    const player = riffy.players.get(guild.id);
    if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
    if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
    }

    player.stop();
    const container = createSimpleContainer('Skipped', 'Skipped to next track', config.emojis.skip);
    await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
  }

  if (commandName === 'stop') {
    const player = riffy.players.get(guild.id);
    if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
    if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
    }

    player.destroy();
    const container = createSimpleContainer('Stopped', 'Stopped and cleared queue', config.emojis.stop);
    await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
  }

  if (commandName === 'volume') {
    const player = riffy.players.get(guild.id);
    if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
    if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
      return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
    }

    const volume = options.getInteger('level');
    player.setVolume(volume);
    const container = createSimpleContainer('Volume Set', `Volume set to ${volume}%`, config.emojis.volume);
    await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
  }

  if (commandName === 'queue') {
    const player = riffy.players.get(guild.id);
    if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });

    if (player.queue.length === 0 && !player.current) {
      return interaction.reply({ content: `${config.emojis.error} Queue is empty`, ephemeral: true });
    }

    const queueContainer = createQueueContainer(player, guild, interaction.user);
    await interaction.reply({ components: [queueContainer], flags: MessageFlags.IsComponentsV2 });
  }

  if (commandName === 'nowplaying') {
    const player = riffy.players.get(guild.id);
    if (!player || !player.current) {
      return interaction.reply({ content: `${config.emojis.error} Nothing is playing`, ephemeral: true });
    }

    const info = player.current.info ?? {};
    let thumbnail = info.artworkUrl || info.thumbnail || null;

    if (!thumbnail && info.uri && info.uri.includes('youtube.com')) {
      const videoId = info.uri.split('v=')[1]?.split('&')[0];
      if (videoId) {
        thumbnail = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
      }
    }

    if (!thumbnail && info.uri && info.uri.includes('youtu.be')) {
      const videoId = info.uri.split('youtu.be/')[1]?.split('?')[0];
      if (videoId) {
        thumbnail = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
      }
    }

    if (!thumbnail) {
      thumbnail = 'https://i.imgur.com/QYJfXQv.png';
    }

    const currentPosition = player.position || 0;
    const totalDuration = info.length || 0;
    const status = player.paused ? '⏸️ Paused' : '▶️ Playing';

          const description = `**[${info.title || 'Unknown Title'}](${info.uri || 'https://youtube.com'})**\n\n**Status:** ${status}\n**Current Duration:** ${formatTime(currentPosition)} / ${formatTime(totalDuration)}\n**Requested By:** <@${player.current.info.requester}>\n**Loop:** ${(!player.loop || player.loop === 'none') ? 'off' : player.loop}`;

          const container = new ContainerBuilder()
            .addSectionComponents(
              new SectionBuilder()
                .addTextDisplayComponents(
                  new TextDisplayBuilder()
                    .setContent(`## ${config.emojis.music} Now Playing\n${description}`)
                )
                .setThumbnailAccessory(
                  new ThumbnailBuilder()
                    .setURL(thumbnail)
                    .setDescription(info.title || 'Song Thumbnail')
                )
            )
            .addSeparatorComponents(
              new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
            );

          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'shuffle') {
          const player = riffy.players.get(guild.id);
          if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
          if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
            return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
          }
          if (player.queue.length === 0) {
            return interaction.reply({ content: `${config.emojis.error} Queue is empty`, ephemeral: true });
          }

          player.queue.shuffle();
          const container = createSimpleContainer('Shuffled', 'Shuffled the queue', config.emojis.shuffle);
          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'loop') {
          const player = riffy.players.get(guild.id);
          if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
          if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
            return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
          }

          const mode = options.getString('mode');
          player.setLoop(mode);
          const container = createSimpleContainer('Loop Set', `Loop set to: ${mode}`, config.emojis.loop);
          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'remove') {
          const player = riffy.players.get(guild.id);
          if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
          if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
            return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
          }

          const position = options.getInteger('position') - 1;
          if (position < 0 || position >= player.queue.length) {
            return interaction.reply({ content: `${config.emojis.error} Invalid position`, ephemeral: true });
          }

          const removed = player.queue.remove(position);
          const container = createSimpleContainer('Removed', `Removed: ${removed.info.title}`, config.emojis.success);
          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'move') {
          const player = riffy.players.get(guild.id);
          if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
          if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
            return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
          }

          const from = options.getInteger('from') - 1;
          const to = options.getInteger('to') - 1;

          if (from < 0 || from >= player.queue.length || to < 0 || to >= player.queue.length) {
            return interaction.reply({ content: `${config.emojis.error} Invalid positions`, ephemeral: true });
          }

          const track = player.queue.remove(from);
          player.queue.splice(to, 0, track);
          const container = createSimpleContainer('Moved', `Moved: ${track.info.title}`, config.emojis.success);
          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'clearqueue') {
          const player = riffy.players.get(guild.id);
          if (!player) return interaction.reply({ content: `${config.emojis.error} No player found`, ephemeral: true });
          if (!member.voice.channel || member.voice.channel.id !== player.voiceChannel) {
            return interaction.reply({ content: `${config.emojis.error} You need to be in the same voice channel`, ephemeral: true });
          }

          player.queue.clear();
          const container = createSimpleContainer('Queue Cleared', 'Cleared the queue', config.emojis.success);
          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === '247') {
          const player = riffy.players.get(guild.id);
          if (!member.voice.channel) {
            return interaction.reply({ content: `${config.emojis.error} You need to be in a voice channel`, ephemeral: true });
          }

          if (queue247.has(guild.id)) {
            queue247.delete(guild.id);
            const container = createSimpleContainer('24/7 Disabled', '24/7 mode disabled', config.emojis.success);
            await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
          } else {
            queue247.add(guild.id);

            if (!player) {
              riffy.createConnection({
                guildId: guild.id,
                voiceChannel: member.voice.channel.id,
                textChannel: channel.id,
                deaf: true
              });
            }

            const container = createSimpleContainer('24/7 Enabled', '24/7 mode enabled', config.emojis.success);
            await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
          }
        }

        if (commandName === 'stats') {
          const statsContainer = createStatsContainer();
          await interaction.reply({ components: [statsContainer], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'ping') {
          const container = createSimpleContainer('Pong!', `Latency: ${client.ws.ping}ms`, config.emojis.info);
          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'invite') {
          const invite = `https://discord.com/api/oauth2/authorize?client_id=${client.user.id}&permissions=3165184&scope=bot%20applications.commands`;

          const container = new ContainerBuilder()
            .addSectionComponents(
              new SectionBuilder()
                .addTextDisplayComponents(
                  new TextDisplayBuilder()
                    .setContent(`## ${config.emojis.success} Invite Bot\n[Click here to invite me](${invite})`)
                )
                .setThumbnailAccessory(
                  new ThumbnailBuilder()
                    .setURL(client.user.displayAvatarURL({ size: 1024 }))
                    .setDescription('Invite Bot')
                )
            )
            .addSeparatorComponents(
              new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
            )
            .addActionRowComponents(
              new ActionRowBuilder()
                .addComponents(
                  new ButtonBuilder()
                    .setLabel('Invite Me')
                    .setStyle(ButtonStyle.Link)
                    .setURL(invite)
                )
            );

          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'support') {
          const container = new ContainerBuilder()
            .addSectionComponents(
              new SectionBuilder()
                .addTextDisplayComponents(
                  new TextDisplayBuilder()
                    .setContent(`## ${config.emojis.info} Support Server\n[Join our support server](${config.supportServer})`)
                )
                .setThumbnailAccessory(
                  new ThumbnailBuilder()
                    .setURL(client.user.displayAvatarURL({ size: 1024 }))
                    .setDescription('Support Server')
                )
            )
            .addSeparatorComponents(
              new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true)
            )
            .addActionRowComponents(
              new ActionRowBuilder()
                .addComponents(
                  new ButtonBuilder()
                    .setLabel('Support')
                    .setStyle(ButtonStyle.Link)
                    .setURL(config.supportServer)
                )
            );

          await interaction.reply({ components: [container], flags: MessageFlags.IsComponentsV2 });
        }

        if (commandName === 'help') {
          const helpContainer = createHelpContainer();
          await interaction.reply({ components: [helpContainer], flags: MessageFlags.IsComponentsV2 });
        }
      
      });

      if (config.enablePrefix) {

  const fs = require('fs');

  client.on('messageCreate', async (message) => {

    if (message.author.bot || !message.guild) return;

    let prefix = config.prefix || '.';

    // Dynamic Prefix
    try {
      if (fs.existsSync('./prefix.json')) {
        const data = JSON.parse(fs.readFileSync('./prefix.json', 'utf8'));
        prefix = data.prefix || '.';
      }
    } catch (err) {
      console.log('Prefix file error:', err);
    }

    const mention = `<@${client.user.id}>`;
const mentionNick = `<@!${client.user.id}>`;

if (
  !message.content.startsWith(prefix) &&
  !message.content.startsWith(mention) &&
  !message.content.startsWith(mentionNick)
) return;

    let content = message.content;

if (content.startsWith(prefix)) {
  content = content.slice(prefix.length);
} else if (content.startsWith(mention)) {
  content = content.slice(mention.length);
} else if (content.startsWith(mentionNick)) {
  content = content.slice(mentionNick.length);
}

const args = content.trim().split(/ +/);
const command = args.shift()?.toLowerCase();
    // CHANGE PREFIX
    if (command === 'prefix') {

      if (!message.member.permissions.has('Administrator')) {
        return message.reply('❌ Administrator only command');
      }

      const newPrefix = args[0];

      if (!newPrefix) {
        return message.reply(`Usage: ${prefix}prefix <newprefix>`);
      }

      fs.writeFileSync(
        './prefix.json',
        JSON.stringify({ prefix: newPrefix }, null, 2)
      );

      return message.reply(`✅ Prefix changed to: ${newPrefix}`);
    }

    // PLAY
    if (command === 'play') {

      if (!message.member.voice.channel) {
        return message.reply('❌ Join a voice channel first');
      }

      if (!isLavalinkConnected) {
        return message.reply('❌ Lavalink not connected');
      }

      const query = args.join(' ');

      if (!query) {
        return message.reply('❌ Please provide a song name or URL');
      }

      let player = riffy.players.get(message.guild.id);

      if (!player) {
        player = riffy.createConnection({
          guildId: message.guild.id,
          voiceChannel: message.member.voice.channel.id,
          textChannel: message.channel.id,
          deaf: true
        });
      }

      const resolve = await riffy.resolve({
        query,
        requester: message.author.id
      });

      if (!resolve || !resolve.tracks.length) {
        return message.reply('❌ No results found');
      }

      const track = resolve.tracks[0];
      track.info.requester = message.author.id;

      player.queue.add(track);

      message.reply(`🎵 Added: ${track.info.title}`);

      if (!player.playing && !player.paused) {
        player.play();
      }
    }

    // SKIP
    if (command === 'skip') {

      const player = riffy.players.get(message.guild.id);

      if (!player) {
        return message.reply('❌ No player found');
      }

      player.stop();

      return message.reply('⏭ Skipped');
    }

    // PAUSE
    if (command === 'pause') {

      const player = riffy.players.get(message.guild.id);

      if (!player) {
        return message.reply('❌ No player found');
      }

      player.pause(true);

      return message.reply('⏸ Paused');
    }
// VOLUME
if (command === 'volume') {

    const player = riffy.players.get(message.guild.id);

    if (!player) {
        return message.reply('❌ No player found');
    }

    const volume = parseInt(args[0]);

    if (!volume || isNaN(volume)) {
        return message.reply('❌ Please provide volume 1-200');
    }

    if (volume < 1 || volume > 200) {
        return message.reply('❌ Volume must be between 1 and 200');
    }

    player.setVolume(volume);

    return message.reply(`🔊 Volume set to ${volume}%`);
}
    // RESUME
    if (command === 'resume') {

      const player = riffy.players.get(message.guild.id);

      if (!player) {
        return message.reply('❌ No player found');
      }

      player.pause(false);

      return message.reply('▶️ Resumed');
    }

  });
  }

client.login(config.token);
