// pages/grade-select/grade-select.js
const app = getApp()

Page({
  data: {
    backgroundImage: '/images/background-my.jpg',
    selectedGrade: 0
  },

  onLoad(options) {
    // 如果是从设置页面过来的，可能有特殊参数
    if (options.mode === 'change') {
      wx.showToast({
        title: '请重新选择年级',
        icon: 'none'
      })
    }
    
    // 检查是否已选择过年级
    const userInfo = app.globalData.userInfo
    if (userInfo && userInfo.grade && options.mode !== 'change') {
      // 如果已有年级且不是修改模式，直接跳转到统一首页
      this.navigateToHome(userInfo.grade)
    }
  },

  // 选择年级
  selectGrade(e) {
    const grade = parseInt(e.currentTarget.dataset.grade)
    this.setData({ selectedGrade: grade })
  },

  // 确认选择
  confirmGrade() {
    if (!this.data.selectedGrade) {
      wx.showToast({
        title: '请先选择年级',
        icon: 'none'
      })
      return
    }

    wx.showLoading({
      title: '正在进入...',
      mask: true
    })

    // 保存年级到数据库
    this.saveGradeToDatabase(this.data.selectedGrade)
  },

  // 保存年级到数据库
  saveGradeToDatabase(grade) {
    const db = wx.cloud.database()
    const openid = app.globalData.openid

    // 如果没有openid（游客模式），直接跳转
    if (!openid || openid.startsWith('temp_')) {
      this.handleGuestMode(grade)
      return
    }

    db.collection('users').where({
      _openid: openid
    }).get().then(res => {
      if (res.data.length > 0) {
        // 更新年级
        return db.collection('users').doc(res.data[0]._id).update({
          data: {
            grade: grade,
            updatedAt: db.serverDate()
          }
        })
      } else {
        // 创建新用户记录
        return db.collection('users').add({
          data: {
            _openid: openid,
            grade: grade,
            nickName: app.globalData.userInfo?.nickName || '',
            avatarUrl: app.globalData.userInfo?.avatarUrl || '',
            signDays: 0,
            totalTasks: 0,
            wrongCount: 0,
            favoriteCount: 0,
            createdAt: db.serverDate()
          }
        })
      }
    }).then(() => {
      // 更新全局变量
      if (!app.globalData.userInfo) {
        app.globalData.userInfo = {}
      }
      app.globalData.userInfo.grade = grade
      
      wx.hideLoading()
      
      // 跳转到统一首页
      this.navigateToHome(grade)
    }).catch(err => {
      console.error('保存年级失败', err)
      wx.hideLoading()
      
      // 更友好的错误提示
      wx.showModal({
        title: '保存失败',
        content: '网络连接异常，是否以游客模式继续？',
        confirmText: '游客模式',
        cancelText: '重试',
        success: (res) => {
          if (res.confirm) {
            this.handleGuestMode(grade)
          } else if (res.cancel) {
            // 限制重试次数，避免无限递归
            if (!this.retryCount) {
              this.retryCount = 0
            }
            if (this.retryCount < 2) {
              this.retryCount++
              this.saveGradeToDatabase(grade)
            } else {
              wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
              this.handleGuestMode(grade)
            }
          }
        }
      })
    })
  },

  onUnload() {
    this.retryCount = 0
  },

  // 游客模式处理
  handleGuestMode(grade) {
    // 更新全局变量
    if (!app.globalData.userInfo) {
      app.globalData.userInfo = {}
    }
    app.globalData.userInfo.grade = grade
    app.globalData.isGuest = true

    wx.setStorageSync('guestGrade', grade)
    wx.setStorageSync('userInfo', app.globalData.userInfo)
    
    wx.hideLoading()
    
    // 跳转到统一首页
    this.navigateToHome(grade)
  },

  // 跳转到统一首页
  navigateToHome(grade) {
    wx.reLaunch({
      url: `/pages/home/home?grade=${grade}`
    })
  }
})