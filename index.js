require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  SlashCommandBuilder,
  Routes,
  REST,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  EmbedBuilder,
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel],
});

const TOKEN = process.env.TOKEN;
const GUILD_ID = '1425807672921292892'; // 👈 Your server ID here

// === Register Slash Command ===
const commands = [
  new SlashCommandBuilder()
    .setName('rpnamerequest')
    .setDescription('Request an RP name.')
    .addStringOption((option) =>
      option
        .setName('name')
        .setDescription('Enter your requested RP name.')
        .setRequired(true)
    ),
].map((command) => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

client.once('ready', async () => {
  console.log(`✅ Logged in as ${client.user.tag}`);

  // Register command instantly for your server
  try {
    await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), {
      body: commands,
    });
    console.log('📜 Slash command registered (guild-specific).');
  } catch (err) {
    console.error('Error registering command:', err);
  }
});

// === Handle /rpnamerequest command ===
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === 'rpnamerequest') {
    const requestedName = interaction.options.getString('name');
    const guild = interaction.guild;
    const role = guild.roles.cache.find((r) => r.name === 'Battalion Headquarters');

    if (!role)
      return interaction.reply({
        content: '❌ The Battalion Headquarters role does not exist.',
        ephemeral: true,
      });

    const membersWithRole = role.members.map((member) => member);
    if (membersWithRole.length === 0)
      return interaction.reply({
        content: '❌ No members with the Battalion Headquarters role found.',
        ephemeral: true,
      });

    // Pick one random HQ member
    const chosenHQ = membersWithRole[Math.floor(Math.random() * membersWithRole.length)];

    const embed = new EmbedBuilder()
      .setTitle('🪖 New RP Name Request')
      .setDescription(`**Requested Name:** ${requestedName}\n**From:** ${interaction.user.tag}`)
      .setColor('Blue')
      .setTimestamp();

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('accept_reason').setLabel('✅ Accept (With Reason)').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('accept_no_reason').setLabel('✅ Accept (No Reason)').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('decline_reason').setLabel('❌ Decline (With Reason)').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('decline_no_reason').setLabel('❌ Decline (No Reason)').setStyle(ButtonStyle.Secondary)
    );

    try {
      await chosenHQ.send({ embeds: [embed], components: [buttons] });
      await interaction.reply({
        content: `✅ Your RP name request **${requestedName}** has been sent to ${chosenHQ.user.tag}.`,
        ephemeral: true,
      });
    } catch (err) {
      console.error('DM error:', err);
      await interaction.reply({
        content: '❌ Could not DM a Battalion HQ member. Their DMs might be closed.',
        ephemeral: true,
      });
    }
  }
});

// === Handle Button Interactions ===
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton()) return;

  const [action, type] = interaction.customId.split('_');
  const embed = interaction.message.embeds[0];
  const requesterTag = embed.description.match(/\*\*From:\*\* (.*)/)[1];
  const requestedName = embed.description.match(/\*\*Requested Name:\*\* (.*)\n/)[1];
  const requester = client.users.cache.find((u) => u.tag === requesterTag);

  if (!requester)
    return interaction.reply({
      content: '❌ Could not find the requester.',
      ephemeral: true,
    });

  // If action requires a reason
  if (type === 'reason') {
    const modal = new ModalBuilder()
      .setCustomId(`${action}_modal`)
      .setTitle(`${action === 'accept' ? 'Accept' : 'Decline'} Request`);

    const reasonInput = new TextInputBuilder()
      .setCustomId('reason')
      .setLabel('Enter your reason')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true);

    const row = new ActionRowBuilder().addComponents(reasonInput);
    modal.addComponents(row);
    await interaction.showModal(modal);
  } else {
    const resultEmbed = new EmbedBuilder()
      .setTitle(action === 'accept' ? '✅ Request Accepted' : '❌ Request Declined')
      .setDescription(`Your RP name request **${requestedName}** was ${action === 'accept' ? 'accepted' : 'declined'} by ${interaction.user.tag}.`)
      .setColor(action === 'accept' ? 'Green' : 'Red')
      .setTimestamp();

    await requester.send({ embeds: [resultEmbed] });
    await interaction.reply({ content: '✅ Request handled and requester notified.', ephemeral: true });
  }
});

// === Handle Modal Submissions (for reasons) ===
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isModalSubmit()) return;

  const action = interaction.customId.startsWith('accept') ? 'accept' : 'decline';
  const reason = interaction.fields.getTextInputValue('reason');
  const embed = interaction.message?.embeds?.[0];

  if (!embed)
    return interaction.reply({ content: '❌ Could not find the original request embed.', ephemeral: true });

  const requesterTag = embed.description.match(/\*\*From:\*\* (.*)/)[1];
  const requestedName = embed.description.match(/\*\*Requested Name:\*\* (.*)\n/)[1];
  const requester = client.users.cache.find((u) => u.tag === requesterTag);

  if (!requester)
    return interaction.reply({ content: '❌ Could not find the requester.', ephemeral: true });

  const resultEmbed = new EmbedBuilder()
    .setTitle(action === 'accept' ? '✅ Request Accepted' : '❌ Request Declined')
    .setDescription(
      `Your RP name request **${requestedName}** was ${action === 'accept' ? 'accepted' : 'declined'} by ${interaction.user.tag}.\n\n**Reason:** ${reason}`
    )
    .setColor(action === 'accept' ? 'Green' : 'Red')
    .setTimestamp();

  await requester.send({ embeds: [resultEmbed] });
  await interaction.reply({ content: '✅ Request handled and requester notified.', ephemeral: true });
});

client.login(TOKEN);
