const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Group = require('../models/Group');
const Profile = require('../models/Profile');

// @route   POST api/groups/create
// @desc    Create a new group activity
// @access  Private
router.post('/create', auth, async (req, res) => {
    const { interestTag, duration } = req.body;

    try {
        // Check if group already exists for this interest
        let group = await Group.findOne({ interestTag, isActive: true });
        if (group) {
            return res.status(400).json({ msg: `A group for ${interestTag} already exists.` });
        }

        // Calculate expiry
        const expiryTime = new Date();
        expiryTime.setMinutes(expiryTime.getMinutes() + parseInt(duration));

        const newGroup = new Group({
            creatorId: req.user.id,
            interestTag,
            durationMinutes: duration,
            expiryTime,
            members: [req.user.id] // Creator joins immediately
        });

        const savedGroup = await newGroup.save();
        res.json(savedGroup);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/groups/join/:id
// @desc    Join an existing group
// @access  Private
router.post('/join/:id', auth, async (req, res) => {
    try {
        const group = await Group.findById(req.params.id);

        if (!group || !group.isActive) {
            return res.status(404).json({ msg: 'Group not found or inactive' });
        }

        if (group.members.includes(req.user.id)) {
            return res.status(400).json({ msg: 'Already a member' });
        }

        group.members.push(req.user.id);
        await group.save();

        res.json(group);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET api/groups/active
// @desc    Get all active groups
// @access  Private
router.get('/active', auth, async (req, res) => {
    try {
        const groups = await Group.find({ isActive: true })
            .populate('creatorId', 'name')
            .sort({ startTime: -1 });
        res.json(groups);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

const Message = require('../models/Message');
const User = require('../models/User');

// @route   POST api/groups/leave/:id
// @desc    Leave an active group
// @access  Private
router.post('/leave/:id', auth, async (req, res) => {
    try {
        const group = await Group.findById(req.params.id);

        if (!group || !group.isActive) {
            return res.status(404).json({ msg: 'Group not found or inactive' });
        }

        // Remove user from members
        group.members = group.members.filter(m => m.toString() !== req.user.id);

        // If no members left or creator leaves, we might want to deactivate
        if (group.members.length === 0 || group.creatorId.toString() === req.user.id) {
            group.isActive = false;
        }

        await group.save();
        res.json({ msg: 'Left group successfully', group });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   GET api/groups/messages/:groupId
// @desc    Get messages for a group
// @access  Private (Members Only)
router.get('/messages/:groupId', auth, async (req, res) => {
    try {
        const group = await Group.findById(req.params.groupId);
        if (!group || !group.isActive) return res.status(404).json({ msg: 'Group not found' });

        if (!group.members.includes(req.user.id)) {
            return res.status(403).json({ msg: 'Access denied. You are not a member of this group.' });
        }

        const messages = await Message.find({ groupId: req.params.groupId }).sort({ createdAt: 1 });
        res.json(messages);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// @route   POST api/groups/messages/:groupId
// @desc    Send a message to a group
// @access  Private (Members Only)
router.post('/messages/:groupId', auth, async (req, res) => {
    try {
        const { content } = req.body;
        const group = await Group.findById(req.params.groupId);
        if (!group || !group.isActive) return res.status(404).json({ msg: 'Group not found' });

        if (!group.members.includes(req.user.id)) {
            return res.status(403).json({ msg: 'Cannot send message. You are not a member of this group.' });
        }

        const user = await User.findById(req.user.id);

        const newMessage = new Message({
            groupId: req.params.groupId,
            senderId: req.user.id,
            senderName: user.name,
            content
        });

        await newMessage.save();
        res.json(newMessage);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
