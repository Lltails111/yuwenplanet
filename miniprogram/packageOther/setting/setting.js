// pages/setting/setting.js
const app = getApp()

Page({
  data: {
    // 用户信息
    userInfo: {
      nickName: '',
      avatarUrl: ''
    },
    gradeName: '初一',
    
    // 学习设置
    dailyReminder: false,
    
    // 界面设置
    fontSizeName: '标准',
    
    // 其他
    cacheSize: '0KB',
    
    // 弹窗控制
    showFontModal: false,
    
    // 字体选项
    fonts: [
      { id: 'small', name: '小', size: '28rpx' },
      { id: 'normal', name: '标准', size: '32rpx' },
      { id: 'large', name: '大', size: '36rpx' }
    ],
    currentFont: 'normal'
  },

  onLoad() {
    this.loadUserInfo()
    this.loadSettings()
    this.getCacheSize()
  },

  onShow() {
    // 每次显示页面时刷新用户信息（从年级选择页返回时）
    this.loadUserInfo()
  },

  // 加载用户信息
  loadUserInfo() {
    const userInfo = app.globalData.userInfo
    if (userInfo) {
      this.setData({
        userInfo: {
          nickName: userInfo.nickName || '微信用户',
          avatarUrl: userInfo.avatarUrl || ''
        }
      })
      
      const gradeMap = { 1: '初一', 2: '初二', 3: '初三' }
      this.setData({
        gradeName: gradeMap[userInfo.grade] || '未选择'
      })
    }
  },

  // 加载本地设置
  loadSettings() {
    const dailyReminder = wx.getStorageSync('dailyReminder') || false
    const currentFont = wx.getStorageSync('currentFont') || 'normal'
    
    const fontMap = { small: '小', normal: '标准', large: '大' }
    
    this.setData({
      dailyReminder,
      currentFont,
      fontSizeName: fontMap[currentFont]
    })
  },

  // 获取缓存大小
  getCacheSize() {
    wx.getStorageInfo({
      success: (res) => {
        const size = (res.currentSize / 1024).toFixed(2)
        this.setData({ cacheSize: `${size}KB` })
      }
    })
  },

  // 显示用户信息
  showUserInfo() {
    wx.showModal({
      title: '个人信息',
      content: `昵称：${this.data.userInfo.nickName}\n年级：${this.data.gradeName}`,
      confirmText: '修改年级',
      cancelText: '关闭',
      success: (res) => {
        if (res.confirm) {
          this.changeGrade()
        }
      }
    })
  },

  // 修改年级
  changeGrade() {
    wx.navigateTo({
      url: '/pages/grade-select/grade-select?mode=change',
      success: () => {
        // 修复：使用 onShow 生命周期自动刷新，不需要手动调用
        // 页面返回时会触发 onShow，自动执行 loadUserInfo()
      }
    })
  },

  // 每日提醒开关
  onReminderChange(e) {
    this.setData({ dailyReminder: e.detail.value })
    wx.setStorageSync('dailyReminder', this.data.dailyReminder)
    
    if (this.data.dailyReminder) {
      // 请求订阅消息权限
      wx.requestSubscribeMessage({
        tmplIds: ['your-template-id'], // 需要在小程序后台申请
        success: (res) => {
          console.log('订阅成功', res)
        }
      })
    }
  },

  // 选择字体大小
  selectFontSize() {
    this.setData({ showFontModal: true })
  },

  closeFontModal() {
    this.setData({ showFontModal: false })
  },

  selectFontOption(e) {
    const fontId = e.currentTarget.dataset.id
    const fontMap = { small: '小', normal: '标准', large: '大' }
    
    this.setData({
      currentFont: fontId,
      fontSizeName: fontMap[fontId],
      showFontModal: false
    })
    
    wx.setStorageSync('currentFont', fontId)
    this.applyFontSize(fontId)
  },

  applyFontSize(fontId) {
    const sizes = {
      small: '28rpx',
      normal: '32rpx',
      large: '36rpx'
    }
    
    // 设置全局字体大小
    wx.setStorageSync('fontSize', sizes[fontId])
    
    // 可以通知其他页面更新字体
  },

  // 清除缓存
  clearCache() {
    wx.showModal({
      title: '清除缓存',
      content: '确定要清除所有缓存数据吗？这不会影响你的学习记录。',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync()
          this.setData({ cacheSize: '0KB' })
          wx.showToast({
            title: '清除成功',
            icon: 'success'
          })
        }
      }
    })
  },

  // 关于我们
  showAbout() {
    wx.showModal({
      title: '关于我们',
      content: '每日语文星球\n版本：v1.0.0\n\n一款专为小学生设计的趣味语文学习小程序。',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  // 隐私政策
  showPrivacy() {
    wx.showModal({
      title: '隐私政策',
      content: '我们重视您的隐私保护，不会收集任何个人敏感信息。学习数据仅用于记录您的学习进度。',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  // 退出登录
  handleLogout() {
    wx.showModal({
      title: '确认退出',
      content: '退出登录后需要重新选择年级，确定要退出吗？',
      success: (res) => {
        if (res.confirm) {
          // 清除本地存储
          wx.clearStorageSync()
          
          // 重置全局数据
          app.globalData.openid = ''
          app.globalData.userInfo = null
          
          // 跳转到年级选择页
          wx.reLaunch({
            url: '/pages/grade-select/grade-select'
          })
        }
      }
    })
  },

  // 分享
  onShareAppMessage() {
    return {
      title: '每日语文星球 - 让学习更有趣',
      path: '/pages/setting/setting'
    }
  }
})